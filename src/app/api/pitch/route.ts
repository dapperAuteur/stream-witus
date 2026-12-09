import { after } from "next/server";
import { type NextRequest, NextResponse } from "next/server";
import { badRequest } from "@/lib/api";
import { INBOX_NAME_MAX, isBot, isEmail, isInboxName, recordInboxSubmission, submitToInbox } from "@/lib/inbox";

const MEDIA_TYPES = ["book", "movie", "tv_show", "podcast", "music", "other"];

// Public "pitch your media" form. No auth.
export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null);
  if (!body) return badRequest("Invalid request");
  if (isBot(body)) return NextResponse.json({ ok: true });

  const name = String(body.name ?? "").trim();
  const email = String(body.email ?? "").trim();
  const title = String(body.title ?? "").trim();
  const mediaType = MEDIA_TYPES.includes(body.media_type) ? body.media_type : "other";
  const pitch = String(body.pitch ?? "").trim();
  if (!name) return badRequest("name is required");
  if (!isInboxName(name)) return badRequest(`name must be ${INBOX_NAME_MAX} characters or fewer`);
  if (!isEmail(email)) return badRequest("a valid email is required");
  if (!title) return badRequest("title is required");
  if (!pitch) return badRequest("a short pitch is required");

  // Local mirror is the reliable capture; the forward to witus-inbox is best-effort.
  const payload = { media_type: mediaType, title, link: String(body.link ?? "").trim() || null, pitch };
  after(async () => {
    await recordInboxSubmission("pitch-media", { name, email, payload });
    await submitToInbox("pitch-media", { name, email, payload });
  });
  return NextResponse.json({ ok: true });
}
