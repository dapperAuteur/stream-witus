import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { INBOX_NAME_MAX, isInboxEmail, toInboxSubmission } from "@/lib/inbox-contract";

// The WitUS Inbox (witus-inbox app/api/ingest/route.ts) refuses the WHOLE submission with a
// 400 when submitter_email fails zod 4's z.string().email().max(255) or submitter_name is
// empty. These tests pin this app's checks to those rules, and each one names the old
// behavior it would have caught.

const OLD_LOOSE_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Addresses the old check let through that the Inbox refuses.
const LOOSE_BUT_REFUSED = [
  "a!b@x.io",
  "sam@example.c",
  "jane@gmail.c0m",
  ".lead@example.com",
  "two..dots@example.com",
  "a@b_c.com",
  `${"a".repeat(251)}@x.io`, // 256 characters, one over the cap
];

const mocks = vi.hoisted(() => ({
  env: {
    INBOX_INGEST_URL: "https://inbox.test/api/ingest" as string | undefined,
    INBOX_SOURCE_SLUG: "stream-witus" as string | undefined,
    INBOX_INGEST_SECRET: "x".repeat(32) as string | undefined,
  },
  sendToInbox: vi.fn(),
  insert: vi.fn(),
  afterCallbacks: [] as Array<() => Promise<void>>,
}));

vi.mock("@/lib/env", () => ({ env: mocks.env }));
vi.mock("@/db/client", () => ({
  db: { insert: () => ({ values: () => ({ catch: (fn: () => void) => mocks.insert(fn) }) }) },
}));
vi.mock("@/lib/sender-inbox", () => ({ sendToInbox: mocks.sendToInbox }));
vi.mock("@/lib/access", () => ({ addToWaitlist: vi.fn(async () => undefined) }));
vi.mock("next/server", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/server")>()),
  after: (fn: () => Promise<void>) => {
    mocks.afterCallbacks.push(fn);
  },
}));

describe("isInboxEmail: the Inbox's own email rule", () => {
  it("uses the same email pattern as the Inbox's zod (4.3.6)", () => {
    // witus-inbox's lockfile pins zod 4.3.6; this is its regexes.email, read 2026-12-09.
    // If a zod bump here changes the pattern, this fails: compare it with the Inbox's zod
    // before updating the line, or the app will accept addresses the Inbox refuses.
    expect(z.regexes.email.source).toBe(
      String.raw`^(?!\.)(?!.*\.\.)([A-Za-z0-9_'+\-\.]*)[A-Za-z0-9_+-]@([A-Za-z0-9][A-Za-z0-9\-]*\.)+[A-Za-z]{2,}$`,
    );
  });

  it.each(LOOSE_BUT_REFUSED)("refuses %s, which the old loose pattern accepted", (addr) => {
    expect(OLD_LOOSE_EMAIL.test(addr)).toBe(true);
    expect(isInboxEmail(addr)).toBe(false);
  });

  it.each(["sam@example.com", "first.last+tag@sub.example.co.uk", "o'neil@example.org"])(
    "accepts %s",
    (addr) => expect(isInboxEmail(addr)).toBe(true),
  );

  it("accepts exactly 255 characters", () => {
    expect(isInboxEmail(`${"a".repeat(250)}@x.io`)).toBe(true);
  });
});

describe("toInboxSubmission: the one shaping step before the send", () => {
  it("omits a blank or whitespace-only name instead of sending it", () => {
    expect(toInboxSubmission("pitch-media", { name: "", email: "a@x.io", payload: {} })).not.toHaveProperty(
      "submitter_name",
    );
    expect(toInboxSubmission("pitch-media", { name: "   ", email: "a@x.io", payload: {} })).not.toHaveProperty(
      "submitter_name",
    );
  });

  it("trims the name and caps it at 255", () => {
    expect(toInboxSubmission("x", { name: "  Sam  ", payload: {} }).submitter_name).toBe("Sam");
    expect(toInboxSubmission("x", { name: "n".repeat(400), payload: {} }).submitter_name).toHaveLength(INBOX_NAME_MAX);
  });

  it("never cuts a name in the middle of a character", () => {
    // 128 emoji are 256 UTF-16 units; a plain slice(0, 255) ends on a lone high surrogate,
    // which is not valid text once it reaches the Inbox's database.
    const name = toInboxSubmission("x", { name: "\u{1F600}".repeat(128), payload: {} }).submitter_name;
    expect(name).toBe("\u{1F600}".repeat(127));
    expect(/[\uD800-\uDBFF]$/.test(name ?? "")).toBe(false);
  });

  it("trims a good email and omits one the Inbox would refuse", () => {
    expect(toInboxSubmission("x", { email: "  sam@example.com ", payload: {} }).submitter_email).toBe("sam@example.com");
    for (const addr of LOOSE_BUT_REFUSED) {
      expect(toInboxSubmission("x", { email: addr, payload: {} })).not.toHaveProperty("submitter_email");
    }
    expect(toInboxSubmission("x", { email: "", payload: {} })).not.toHaveProperty("submitter_email");
  });

  it("allows only normal or high priority and caps form_type at 120", () => {
    expect(toInboxSubmission("x", { payload: {} }).priority).toBe("normal");
    expect(toInboxSubmission("x", { priority: "high", payload: {} }).priority).toBe("high");
    expect(
      toInboxSubmission("x", { priority: "urgent" as unknown as "high", payload: {} }).priority,
    ).toBe("normal");
    expect(toInboxSubmission("f".repeat(200), { payload: {} }).form_type).toHaveLength(120);
  });
});

describe("submitToInbox: refusals are logged, never silent, and never log the address", () => {
  let errorSpy: ReturnType<typeof vi.spyOn>;
  let logSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    vi.resetModules();
    mocks.env.INBOX_INGEST_URL = "https://inbox.test/api/ingest";
    mocks.env.INBOX_SOURCE_SLUG = "stream-witus";
    mocks.env.INBOX_INGEST_SECRET = "x".repeat(32);
    mocks.sendToInbox.mockReset();
    errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    logSpy = vi.spyOn(console, "log").mockImplementation(() => {});
  });
  afterEach(() => {
    errorSpy.mockRestore();
    logSpy.mockRestore();
  });

  const allLogged = () => JSON.stringify([...errorSpy.mock.calls, ...logSpy.mock.calls]);

  it("sends the shaped submission: blank name left out", async () => {
    mocks.sendToInbox.mockResolvedValue({ ok: true, status: 201, id: "id" });
    const { submitToInbox } = await import("@/lib/inbox");
    await submitToInbox("be-on-show", { name: "  ", email: "sam@example.com", payload: { a: 1 } });
    const sent = mocks.sendToInbox.mock.calls[0][0].submission;
    expect(sent).toEqual({
      form_type: "be-on-show",
      submitter_email: "sam@example.com",
      priority: "normal",
      payload: { a: 1 },
    });
  });

  it("logs a refusal with form_type and http_status only", async () => {
    mocks.sendToInbox.mockResolvedValue({ ok: false, status: 400, detail: '{"ok":false}' });
    const { submitToInbox } = await import("@/lib/inbox");
    const res = await submitToInbox("pitch-media", { name: "Sam", email: "sam@example.com", payload: {} });
    expect(res).toEqual({ ok: false, status: 400 });
    expect(errorSpy).toHaveBeenCalledWith("[inbox] refused", {
      source: "stream-witus",
      form_type: "pitch-media",
      http_status: 400,
    });
    expect(allLogged()).not.toContain("sam@example.com");
    expect(allLogged()).not.toContain("Sam");
  });

  it("catches a thrown fetch and logs status 0", async () => {
    mocks.sendToInbox.mockRejectedValue(new TypeError("fetch failed: sam@example.com"));
    const { submitToInbox } = await import("@/lib/inbox");
    const res = await submitToInbox("waitlist", { name: "Sam", email: "sam@example.com", payload: {} });
    expect(res).toEqual({ ok: false, status: 0 });
    expect(errorSpy).toHaveBeenCalledWith("[inbox] send threw", {
      source: "stream-witus",
      form_type: "waitlist",
      http_status: 0,
    });
    expect(allLogged()).not.toContain("sam@example.com");
  });

  it("does not log the submitter's email while the Inbox is unconfigured", async () => {
    mocks.env.INBOX_INGEST_URL = undefined;
    const { submitToInbox } = await import("@/lib/inbox");
    await submitToInbox("waitlist", { name: "Sam", email: "sam@example.com", payload: {} });
    expect(mocks.sendToInbox).not.toHaveBeenCalled();
    expect(logSpy).toHaveBeenCalled();
    expect(allLogged()).not.toContain("sam@example.com");
  });
});

describe("public form routes reject at the form what the Inbox would refuse", () => {
  beforeEach(() => {
    vi.resetModules();
    mocks.afterCallbacks.length = 0;
  });

  const post = (path: string, body: Record<string, unknown>) =>
    new NextRequest(`http://localhost${path}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });

  it.each([
    ["/api/contact", "@/app/api/contact/route", { name: "Sam", topic: "books" }],
    ["/api/pitch", "@/app/api/pitch/route", { name: "Sam", title: "T", pitch: "P" }],
    ["/api/access/waitlist", "@/app/api/access/waitlist/route", {}],
    ["/api/access/status", "@/app/api/access/status/route", {}],
  ])("%s answers 400 for a!b@x.io", async (path, mod, extra) => {
    const { POST } = (await import(mod)) as { POST: (r: NextRequest) => Promise<Response> };
    const res = await POST(post(path, { ...extra, email: "a!b@x.io" }));
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "a valid email is required" });
    expect(mocks.afterCallbacks).toHaveLength(0);
  });

  it.each([
    ["/api/contact", "@/app/api/contact/route", { topic: "books" }],
    ["/api/pitch", "@/app/api/pitch/route", { title: "T", pitch: "P" }],
    ["/api/access/waitlist", "@/app/api/access/waitlist/route", {}],
  ])("%s answers 400 for a name over 255 characters", async (path, mod, extra) => {
    const { POST } = (await import(mod)) as { POST: (r: NextRequest) => Promise<Response> };
    const res = await POST(post(path, { ...extra, name: "n".repeat(256), email: "sam@example.com" }));
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "name must be 255 characters or fewer" });
  });
});
