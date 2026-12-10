// Library cards and media apps: the owner's reference for getting more public library cards from a
// distance (non-resident and e-cards, statewide reciprocity) and the apps a card unlocks for movies,
// music, audiobooks and ebooks. BAM, 2026-12-09: "research how to get more library cards in places
// free and easy when not living in the area and libraries with reciprocity offers and apps like libby
// for movies, music, and other media, put in stream wit us admin ... to help find and track content
// for streamwitus."
//
// The data is a committed JSON file (src/lib/library-cards-data.json): every entry was found by web
// search and then read on the institution's own page on the date in `checkedOn`; `status` says
// whether that read happened (VERIFIED) or the entry rests on a secondary account (REPORTED). Fees
// and rules change, so the page tells the reader to open the link before applying. No personal data:
// nothing here names the owner, an account or a card number. Tracking (applied, have, expired) is a
// per-entry status the owner sets on the page, stored in app_settings, never in this file.
//
// PURE: no db, no env, so tests/library-cards.test.ts can pin the data offline.

import data from "./library-cards-data.json";

export const LIBRARY_CARD_KINDS = ["library", "reciprocity", "app"] as const;
export type LibraryCardKind = (typeof LIBRARY_CARD_KINDS)[number];

export const EVIDENCE_STATUSES = ["VERIFIED", "REPORTED"] as const;
export type EvidenceStatus = (typeof EVIDENCE_STATUSES)[number];

export interface LibraryCardEntry {
  kind: LibraryCardKind;
  name: string;
  /** Where the program applies: a state, a city, "US", "worldwide". */
  jurisdiction: string;
  whoQualifies: string;
  /** The page's own wording, with the date it was read. */
  fee: string;
  howToApply: string;
  /** Apps or services the card unlocks (for an app entry: the libraries above that offer it). */
  unlocks: string[];
  /** Media the entry gives access to: movies, music, audiobooks, ebooks, magazines, courses, TV. */
  mediaTypes: string[];
  notes: string;
  sourceUrl: string;
  sourceTitle: string;
  /** ISO date the source page was read. */
  checkedOn: string;
  status: EvidenceStatus;
}

export const LIBRARY_CARD_ENTRIES: LibraryCardEntry[] = data as unknown as LibraryCardEntry[];

export const KIND_LABEL: Record<LibraryCardKind, string> = {
  library: "Library cards you can get from a distance",
  reciprocity: "Reciprocity and statewide programs",
  app: "Apps and services a card unlocks",
};

export const KIND_INTRO: Record<LibraryCardKind, string> = {
  library:
    "Non-resident and e-cards: who may apply, what it costs as the library's own page put it on the date read, and what the card unlocks.",
  reciprocity:
    "Programs that let one card borrow at other libraries, or give every resident of a state a card somewhere.",
  app: "What each app offers, how a card unlocks it, and which of the libraries above provide it. Movies and music are marked.",
};

/** The one-paragraph disclosure the page opens with. */
export const HOW_FOUND_NOTE =
  "How this list was found: the leads came from a web search run by Claude on 2026-12-09; each entry was then read on the institution's own page, and its status says so (VERIFIED) or says the page could not be read that day (REPORTED). No AI tool, chatbot answer or AI-written page is a source here. Fees, eligibility and app lineups change often: open the link and read the page before you apply or pay.";

/** A stable key for an entry (the tracking status is stored under it). */
export const entryKey = (e: Pick<LibraryCardEntry, "kind" | "name">): string => `${e.kind}:${e.name}`;

export const isIndiana = (e: Pick<LibraryCardEntry, "jurisdiction">): boolean => /\bindiana\b|\bIN\b/i.test(e.jurisdiction);

/** True when the entry gives access to this medium ("movies", "music", ...). */
export const carries = (e: Pick<LibraryCardEntry, "mediaTypes">, medium: string): boolean =>
  e.mediaTypes.some((m) => m.toLowerCase().includes(medium.toLowerCase()));

/** Entries grouped by kind, Indiana first inside each group, then by name. */
export function entriesByKind(entries: LibraryCardEntry[] = LIBRARY_CARD_ENTRIES): Record<LibraryCardKind, LibraryCardEntry[]> {
  const out = Object.fromEntries(LIBRARY_CARD_KINDS.map((k) => [k, [] as LibraryCardEntry[]])) as Record<LibraryCardKind, LibraryCardEntry[]>;
  for (const e of entries) out[e.kind].push(e);
  for (const k of LIBRARY_CARD_KINDS) {
    out[k].sort((a, b) => Number(isIndiana(b)) - Number(isIndiana(a)) || a.name.localeCompare(b.name));
  }
  return out;
}

/** Sources, one per distinct URL, in the order the entries are shown. */
export function sourceList(entries: LibraryCardEntry[] = LIBRARY_CARD_ENTRIES): { title: string; url: string; checkedOn: string }[] {
  const seen = new Set<string>();
  const out: { title: string; url: string; checkedOn: string }[] = [];
  for (const e of entries) {
    if (seen.has(e.sourceUrl)) continue;
    seen.add(e.sourceUrl);
    out.push({ title: e.sourceTitle, url: e.sourceUrl, checkedOn: e.checkedOn });
  }
  return out.sort((a, b) => a.title.localeCompare(b.title));
}

// ── The owner's tracking status per entry ──────────────────────────────────────
export const CARD_TRACK_STATUSES = ["none", "want", "applied", "have", "expired"] as const;
export type CardTrackStatus = (typeof CARD_TRACK_STATUSES)[number];
export const CARD_TRACK_LABEL: Record<CardTrackStatus, string> = {
  none: "Not tracked",
  want: "Want it",
  applied: "Applied",
  have: "Have it",
  expired: "Expired, renew",
};
/** The app_settings key the statuses live under, as one JSON object { [entryKey]: status }. */
export const CARD_TRACK_SETTING_KEY = "library_card_track";

export const isCardTrackStatus = (v: unknown): v is CardTrackStatus =>
  typeof v === "string" && (CARD_TRACK_STATUSES as readonly string[]).includes(v);

/** Parse the stored JSON; anything malformed is dropped rather than thrown. */
export function parseCardTrack(raw: string | null | undefined): Record<string, CardTrackStatus> {
  if (!raw) return {};
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return {};
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
  const out: Record<string, CardTrackStatus> = {};
  for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
    if (isCardTrackStatus(v) && v !== "none") out[k] = v;
  }
  return out;
}

/** The set of keys the API accepts. */
export function cardTrackKeys(entries: LibraryCardEntry[] = LIBRARY_CARD_ENTRIES): Set<string> {
  return new Set(entries.map(entryKey));
}
