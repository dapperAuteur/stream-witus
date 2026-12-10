import { describe, expect, it } from "vitest";
import {
  CARD_TRACK_STATUSES,
  EVIDENCE_STATUSES,
  HOW_FOUND_NOTE,
  LIBRARY_CARD_ENTRIES,
  LIBRARY_CARD_KINDS,
  cardTrackKeys,
  carries,
  entriesByKind,
  entryKey,
  isIndiana,
  parseCardTrack,
  sourceList,
} from "@/lib/library-cards";

// The library cards page renders committed data. These keep it honest and safe to publish: every
// entry is complete, every link is https, nothing in it is personal (no email address, no card
// number), every status is one of the two evidence marks, and the tracking parser never throws.

describe("library card entries", () => {
  it("has entries, each complete, with an https source read on an ISO date", () => {
    expect(LIBRARY_CARD_ENTRIES.length).toBeGreaterThan(0);
    for (const e of LIBRARY_CARD_ENTRIES) {
      expect(LIBRARY_CARD_KINDS, e.name).toContain(e.kind);
      expect(EVIDENCE_STATUSES, e.name).toContain(e.status);
      for (const f of ["name", "jurisdiction", "whoQualifies", "fee", "howToApply", "sourceUrl", "sourceTitle"] as const) {
        expect(e[f].trim(), `${e.name}: ${f}`).not.toBe("");
      }
      expect(e.sourceUrl, e.name).toMatch(/^https:\/\//);
      expect(e.checkedOn, e.name).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(Array.isArray(e.unlocks) && Array.isArray(e.mediaTypes), e.name).toBe(true);
    }
  });

  it("carries no personal data and no AI tool as a source", () => {
    const text = JSON.stringify(LIBRARY_CARD_ENTRIES);
    expect(text).not.toMatch(/[\w.+-]+@[\w-]+\.[\w.]+/);
    expect(text).not.toMatch(/\b(chatgpt|gemini|claude|copilot)\b/i);
    expect(HOW_FOUND_NOTE).toMatch(/No AI tool/);
  });

  it("lists each entry once, by kind and name", () => {
    const keys = LIBRARY_CARD_ENTRIES.map(entryKey);
    expect(new Set(keys).size).toBe(keys.length);
    expect(cardTrackKeys()).toEqual(new Set(keys));
  });

  it("puts Indiana first inside each group and lists every kind", () => {
    const groups = entriesByKind();
    for (const k of LIBRARY_CARD_KINDS) {
      const flags = groups[k].map(isIndiana);
      const firstNon = flags.indexOf(false);
      if (firstNon >= 0) expect(flags.slice(firstNon).some(Boolean), k).toBe(false);
    }
    expect(Object.values(groups).reduce((n, g) => n + g.length, 0)).toBe(LIBRARY_CARD_ENTRIES.length);
  });

  it("names at least one app that carries movies and one that carries music", () => {
    const apps = LIBRARY_CARD_ENTRIES.filter((e) => e.kind === "app");
    expect(apps.some((a) => carries(a, "movie") || carries(a, "film") || carries(a, "video"))).toBe(true);
    expect(apps.some((a) => carries(a, "music"))).toBe(true);
  });

  it("dedupes sources by URL", () => {
    const urls = sourceList().map((s) => s.url);
    expect(new Set(urls).size).toBe(urls.length);
  });
});

describe("parseCardTrack", () => {
  it("returns {} for nothing, bad JSON, arrays and non-objects", () => {
    expect(parseCardTrack(null)).toEqual({});
    expect(parseCardTrack("")).toEqual({});
    expect(parseCardTrack("{not json")).toEqual({});
    expect(parseCardTrack("[1,2]")).toEqual({});
    expect(parseCardTrack("42")).toEqual({});
  });

  it("keeps only known statuses and drops 'none'", () => {
    const raw = JSON.stringify({ "library:A": "have", "library:B": "none", "library:C": "bogus", "app:D": 7 });
    expect(parseCardTrack(raw)).toEqual({ "library:A": "have" });
    for (const s of CARD_TRACK_STATUSES) expect(typeof s).toBe("string");
  });
});
