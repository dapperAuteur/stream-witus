import { type NextRequest, NextResponse } from "next/server";
import { getSettingText, setSettingText } from "@/lib/access";
import { logAdminAction } from "@/lib/admin-data";
import { badRequest, notFound } from "@/lib/api";
import {
  CARD_TRACK_SETTING_KEY,
  cardTrackKeys,
  isCardTrackStatus,
  parseCardTrack,
} from "@/lib/library-cards";
import { canManageSettings, canView, requireAdmin } from "@/lib/session";

// The owner's per-entry tracking status for the library cards page (want, applied, have, expired),
// kept as one JSON object in app_settings under CARD_TRACK_SETTING_KEY. Reads for any admin role,
// writes for admin and owner, like the feature flags. Keys are checked against the committed data
// so nothing but a listed entry can be tracked.

const KEYS = cardTrackKeys();

export async function GET() {
  if (!(await requireAdmin(canView))) return notFound();
  return NextResponse.json({ track: parseCardTrack(await getSettingText(CARD_TRACK_SETTING_KEY)) });
}

export async function PUT(request: NextRequest) {
  const admin = await requireAdmin(canManageSettings);
  if (!admin) return notFound();
  const body = await request.json().catch(() => null);
  const key = String(body?.key ?? "");
  const status = body?.status;
  if (!KEYS.has(key) || !isCardTrackStatus(status)) return badRequest("known entry key + status required");
  const track = parseCardTrack(await getSettingText(CARD_TRACK_SETTING_KEY));
  if (status === "none") delete track[key];
  else track[key] = status;
  await setSettingText(CARD_TRACK_SETTING_KEY, JSON.stringify(track));
  await logAdminAction(admin, "library_card.track", { targetId: key, meta: { status } });
  return NextResponse.json({ ok: true, key, status });
}
