import "server-only";
import { db } from "@/db/client";
import { inboxSubmissions } from "@/db/schema/admin";
import { env } from "./env";
import { isInboxEmail, toInboxSubmission, type InboxPriority } from "./inbox-contract";
import { sendToInbox } from "./sender-inbox";

/**
 * Mirror a submission locally so the owner can triage inline in admin. Best-effort: a failed
 * insert is logged with the form type only (a database error can echo the inserted values, so
 * its message is never logged).
 */
export async function recordInboxSubmission(
  formType: string,
  data: { name?: string | null; email?: string | null; payload?: Record<string, unknown> },
): Promise<void> {
  await db
    .insert(inboxSubmissions)
    .values({ formType, name: data.name ?? null, email: data.email ?? null, payload: data.payload ?? {} })
    .catch(() => {
      console.error("[inbox] local mirror insert failed", { form_type: formType });
    });
}

export const hasInbox = Boolean(
  env.INBOX_INGEST_URL && env.INBOX_SOURCE_SLUG && env.INBOX_INGEST_SECRET,
);

/**
 * Forward a public form submission to witus-inbox (HMAC-signed). The secret is
 * server-only, so forms POST to our own /api routes which call this; the browser
 * never sees the secret. Until the inbox source is provisioned (task 07) this logs
 * the form type only and reports success, so the forms work in local dev.
 *
 * Every send goes through `toInboxSubmission`, so a blank name or an email the Inbox
 * would refuse is left out instead of sinking the whole submission. A refusal or a
 * network failure is logged with source, form_type and http_status only (never the
 * body, the address, the name or the secret). No retry: a 4xx is permanent, and the
 * local mirror (`recordInboxSubmission`) keeps the copy.
 */
export async function submitToInbox(
  formType: string,
  data: { name?: string | null; email?: string | null; priority?: InboxPriority; payload: Record<string, unknown> },
): Promise<{ ok: boolean; status: number }> {
  if (!hasInbox) {
    console.log("[inbox:dev] not configured, skipped send", { form_type: formType });
    return { ok: true, status: 200 };
  }
  const submission = toInboxSubmission(formType, data);
  let res: { ok: boolean; status: number };
  try {
    res = await sendToInbox({
      inboxUrl: env.INBOX_INGEST_URL as string,
      sourceSlug: env.INBOX_SOURCE_SLUG as string,
      hmacSecret: env.INBOX_INGEST_SECRET as string,
      submission,
    });
  } catch {
    // fetch threw (DNS, TLS, connection reset). Status 0 = never reached the Inbox.
    console.error("[inbox] send threw", { source: env.INBOX_SOURCE_SLUG, form_type: submission.form_type, http_status: 0 });
    return { ok: false, status: 0 };
  }
  // Iron rule: log only source / form_type / http_status, never the body or secret.
  if (!res.ok) {
    console.error("[inbox] refused", { source: env.INBOX_SOURCE_SLUG, form_type: submission.form_type, http_status: res.status });
  }
  return { ok: res.ok, status: res.status };
}

/**
 * The public forms' email check: the Inbox's own rule (zod 4 `z.string().email().max(255)`),
 * so a visitor sees "a valid email is required" for any address the Inbox would refuse. The
 * old loose pattern /^[^\s@]+@[^\s@]+\.[^\s@]+$/ let through addresses like `a!b@x.io` and
 * `sam@example.c` that the Inbox answers with a 400.
 */
export const isEmail = (v: unknown): v is string => isInboxEmail(v);
export { INBOX_NAME_MAX, isInboxName } from "./inbox-contract";
/** Honeypot: a hidden field real users leave empty; bots fill it. */
export const isBot = (body: Record<string, unknown>) => Boolean(typeof body.company === "string" && body.company.trim());
