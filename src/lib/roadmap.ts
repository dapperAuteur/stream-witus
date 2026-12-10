// Committed snapshot of the roadmap for the in-app admin view (plans/future/01).
// The detailed working roadmap stays in docs/ROADMAP.md (gitignored); keep this
// concise summary in sync when phases land.
export const ROADMAP_MD = `# Stream.WitUS roadmap

## ✅ Shipped
- **Phases 0–8** — scaffold · foundation · owner-scoped isolation gate · media tracker UI ·
  auto-metadata (Open Library + TMDB) · public podcast surface · ReadWitUS book club (spoiler-safe,
  progress-gated) · outbox/inbox wiring · public-ready hardening (profile shelf, RSS, sitemap, robots).
- **Invite-only signup** + waitlist + owner admin.
- **Podcast publishing** absorbed from witus.online — multi-show (\`podcast_shows\`), Disctopia import,
  per-show outbox publishing.
- **Admin dashboard** — stats · health · audit log · outbox control · inbox triage · **role tiers**
  (owner/admin/moderator/monitor + deactivate) · members · feature flags · moderation (episode
  unpublish, feature a public club, discussion-post takedown).
- **Sign in with WitUS** (ecosystem OIDC client).
- **Admin roadmap route** + role/capability tests.
- **Library cards and media apps** (admin, \`/dashboard/admin/library-cards\`): public library cards you can get
  without living there, reciprocity programs (Indiana first), and the apps a card unlocks for movies, music,
  audiobooks and ebooks, each read on the institution's own page and dated; the owner marks each entry Want it,
  Applied, Have it or Expired. Linked from Learn.WitUS's admin for the owner.
- **Canonical iTunes-spec podcast feed** — generated per show at
  \`/feed/podcast/<slug>/rss.xml\` (audio enclosures + channel config in admin). Feed generation done;
  the Apple/Spotify **cutover** is an operator step (task 16).

- **CSV import screen** on \`/dashboard/media\` for moving a media list over from CentenarianOS:
  reports imported / skipped-as-duplicate / rejected rows (with reasons), safe to run twice, and
  maps CentOS season/episode.

- **Error monitoring wired**: \`@sentry/nextjs\` on server/edge/browser pointed at **Better Stack**,
  with a \`beforeSend\` scrubber that strips emails, cookies, auth headers and signed URLs. Inert
  until its DSN is set (task 19), so this is "wired, DSN pending" rather than live.

## ⏳ Operator (no code left)
- Run prod migrations; per-show outbox env + Disctopia re-import (WFC/AAMSAZ) — task 15.
- Set each show's channel config, validate feeds, then coordinate the podcast cutover — task 16.
- Set \`SENTRY_DSN\` / \`NEXT_PUBLIC_SENTRY_DSN\` to the Better Stack DSN (task 19).
`;
