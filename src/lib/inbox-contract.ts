/**
 * The WitUS Inbox's rules for a submission's top-level fields, copied from its ingest schema
 * (witus-inbox app/api/ingest/route.ts, read on origin/main 2026-12-09):
 *
 *   form_type:       z.string().min(1).max(120)
 *   submitter_email: z.string().email().max(255).optional()
 *   submitter_name:  z.string().min(1).max(255).optional()
 *   priority:        z.enum(["normal", "high"]).default("normal")
 *   payload:         z.record(z.string(), z.unknown())
 *
 * One bad field and the Inbox refuses the WHOLE submission with a 400. So the routes check
 * name and email with these same rules before they answer the visitor (a clear "enter a valid
 * email" instead of a silent loss), and `toInboxSubmission` shapes every send so nothing the
 * Inbox refuses ever leaves this app.
 *
 * Pure and free of `server-only` so the tests can import it.
 */
import { z } from "zod";

export const INBOX_FORM_TYPE_MAX = 120;
export const INBOX_EMAIL_MAX = 255;
export const INBOX_NAME_MAX = 255;

// zod 4's `z.string().email()` default pattern. This app's zod (4.4.3) and the Inbox's (4.3.6)
// ship the same regex text; if either upgrade changes it, the test pins the known cases.
const inboxEmail = z.string().email().max(INBOX_EMAIL_MAX);

/** True when the Inbox would accept this exact string as `submitter_email`. */
export function isInboxEmail(value: unknown): value is string {
  return typeof value === "string" && inboxEmail.safeParse(value).success;
}

/** True when the Inbox would accept this exact string as `submitter_name`. */
export function isInboxName(value: unknown): value is string {
  return typeof value === "string" && value.length >= 1 && value.length <= INBOX_NAME_MAX;
}

export type InboxPriority = "normal" | "high";

export interface InboxSubmissionShape {
  form_type: string;
  submitter_email?: string;
  submitter_name?: string;
  priority: InboxPriority;
  payload: Record<string, unknown>;
}

/**
 * Cap a string at `max` UTF-16 code units (what zod's `.max()` counts) without splitting a
 * surrogate pair: a plain `slice` can end on half of an emoji, and that lone half is not
 * valid text once it reaches the Inbox's database.
 */
export function capLength(value: string, max: number): string {
  if (value.length <= max) return value;
  const cut = value.slice(0, max);
  const last = cut.charCodeAt(cut.length - 1);
  return last >= 0xd800 && last <= 0xdbff ? cut.slice(0, -1) : cut;
}

/**
 * Shape one submission to the Inbox's rules, right before the send. Trims name and email,
 * leaves out a blank or whitespace-only name and an email the Inbox would refuse (instead of
 * sending a value that sinks the whole submission), caps the name and form type (never
 * mid-character), and allows only `normal` or `high` priority. The payload is passed through
 * unchanged.
 */
export function toInboxSubmission(
  formType: string,
  data: {
    name?: string | null;
    email?: string | null;
    priority?: InboxPriority;
    payload?: Record<string, unknown>;
  },
): InboxSubmissionShape {
  const shaped: InboxSubmissionShape = {
    form_type: capLength(formType.trim(), INBOX_FORM_TYPE_MAX),
    priority: data.priority === "high" ? "high" : "normal",
    payload: data.payload ?? {},
  };
  const email = typeof data.email === "string" ? data.email.trim() : "";
  if (isInboxEmail(email)) shaped.submitter_email = email;
  const name = typeof data.name === "string" ? data.name.trim() : "";
  if (name) shaped.submitter_name = capLength(name, INBOX_NAME_MAX);
  return shaped;
}
