# Stream.WitUS

**stream.witus.online** — a personal-first cross-media tracker and companion for the **All The
Spoilers** podcast (books / movies / TV), plus the **ReadWitUS** book club, with **spoilers as a
progress-gated, first-class feature**. Extracted from the CentenarianOS media tracker and rebuilt on
the WitUS ecosystem stack (mirrors `witus-learn`).

> Build status: **the full 8-phase build is complete** (scaffold · foundation · isolation gate ·
> tracker UI · auto-metadata · public podcast surface · ReadWitUS book club · outbox/inbox wiring ·
> public-ready hardening), plus invite-only signup + an owner admin dashboard. Post-v1 ideas live in
> `plans/future/`. Inbox still needs its `stream-witus` source provisioned (task 07).

## Stack

Next.js 16 (App Router, `--webpack`) · TypeScript · Tailwind v4 · Neon Postgres + Drizzle ORM +
drizzle-kit · Better Auth (magic-link via Mailgun) · Zod · Vitest · pnpm · Cloudinary · TMDB +
Open Library. `@/*` → `src/*`.

## Architecture

- **Owner-scoped data access** — every owner content query goes through the `src/db/scoped.ts`
  `ScopedDb` chokepoint, scoped by `user_id`. No route handler runs an unscoped read; by-id reads
  return null (caller 404s) across owners — never a redirect.
- **Public read path** — logged-out reads (public show notes at `/episodes`, public clubs at
  `/clubs/[slug]`) go through the separate `src/db/public.ts` chokepoint, which filters
  `visibility = 'public'` and never returns a private row. The additive multi-user dimension the
  owner-scoped design anticipated.
- **Membership-scoped clubs** — `src/db/clubs.ts` scopes ReadWitUS club content by membership, and
  enforces the spoiler-safe gate: a discussion post tied to milestone N is returned with its **body
  withheld** to members below N (the spoiler never crosses the wire), not merely CSS-blurred.
- **Error monitoring** via `@sentry/nextjs` on all three runtimes (server, edge, browser), pointed at
  **Better Stack** (it ingests the standard Sentry SDK, so the vendor is one env var). Guarded on the
  DSN: with `SENTRY_DSN` / `NEXT_PUBLIC_SENTRY_DSN` unset the SDK never initialises and nothing is
  sent. A `beforeSend` scrubber (`src/lib/sentry-scrub.ts`, tested in `tests/sentry-scrub.test.ts`)
  strips emails, cookies, auth headers, JWTs, the TMDB `?api_key=`, Cloudinary signed-delivery URLs
  and signed podcast media URLs before an event leaves the app, while keeping UUID resource URLs so a
  report is still triageable.
- **Ecosystem SSO** — "Sign in with WitUS" (Better Auth `genericOAuth`, providerId `witus`,
  against the `accounts.witus.online` IdP), plus two behaviours layered on it. **"Continue as
  <name>"**: `/signin` renders the magic-link form immediately and, in parallel, asks the IdP's
  `/api/ecosystem/session` (CORS, credentialed, 4s timeout) whether this browser already has a WitUS
  session; if it answers, the button relabels itself. A blocked, failed, or timed-out probe is
  completely invisible — the name is display copy, never a credential, and identity is established
  only by the OIDC code flow the click starts. A one-shot marker (`sessionStorage` +
  `?sso=tried`, set BEFORE the redirect) stops the stale-session redirect loop. **Sign out vs.
  sign out of WitUS everywhere** (BAM, 2026-10-29): **Sign out** ends only the Stream.WitUS session
  and goes to `/signin`; the WitUS session and other WitUS apps stay signed in. **Sign out of WitUS
  everywhere** destroys the local session FIRST, then hands off to the IdP's `end_session` endpoint,
  so an unreachable IdP still leaves you signed out here; other WitUS apps stay signed in until you
  sign out of them (the help text next to it says so). "Continue as" and the "everywhere" control
  are dark unless `WITUS_OIDC_CLIENT_ID` is set; plain Sign out always shows. Design + reasoning: `src/lib/silent-sso.ts` and `src/lib/sign-out.ts`; pinned in `tests/silent-sso.test.ts` and `tests/sign-out.test.ts`.
- **Site shell** — `src/components/site-header.tsx` and `site-footer.tsx` are mounted once in the
  root layout, so every page, the 404 and the error boundary included, has them. Signed out, the
  header shows a link named exactly **Sign in**; signed in, an **Account** menu holds Sign out and
  Sign out of WitUS everywhere. Below 768px the nav folds into a **Menu** button. A skip link leads
  to the content. The footer is the ecosystem recipe (Rise Wellness, sibling apps, legal links).
  Errors: `app/not-found.tsx` and `app/error.tsx` render inside the shell, `global-error.tsx`
  carries its own home and Sign in links, a signed-out `/dashboard/...` visit goes to
  `/signin?next=<path>` and returns there after sign-in (`src/proxy.ts`, `src/lib/return-to.ts`),
  and admin pages show a "You don't have access" notice to accounts without the role.
- **Uptime probe** at `GET /api/health` (see below): the one route that proves the database is
  reachable, so a green uptime check means something.
- **Isolation gate** — `tests/isolation/` proves no cross-owner leak. `no-unscoped-reads.test.ts`
  fails the build if any API route imports the raw DB client; `scoped.db.test.ts` proves owner B
  cannot read/patch/delete owner A's data (runs once a Neon DB is configured).

## Setup

```bash
pnpm install
cp .env.example .env.local      # fill in the DB URL + auth secret (see operator tasks)
pnpm db:migrate                 # apply src/db/migrations to Neon
pnpm seed                       # default categories + a sample item + a sample episode (dev)
pnpm dev                        # http://localhost:3050
```

Database env vars are **`STORAGE_`-prefixed** in this project (Vercel–Neon integration):
`STORAGE_DATABASE_URL`, `STORAGE_DATABASE_URL_UNPOOLED`. The plain / `POSTGRES_` forms are also
accepted.

## Scripts

| Command | Purpose |
|---|---|
| `pnpm dev` | Dev server (port 3050) |
| `pnpm build` | Production build (`--webpack`) |
| `pnpm typecheck` | `next typegen && tsc --noEmit` |
| `pnpm lint` | ESLint |
| `pnpm test` | Vitest (isolation suite, the error-report scrubber, CSV import parser + duplicate rule, site nav + sign-in return path) |
| `pnpm test:e2e` | Playwright site-shell tests at 1100px and 320px; starts `pnpm dev` (no secrets needed) or reuses one on :3050 |
| `pnpm test:smoke` | Only the `@smoke` tests; set `PLAYWRIGHT_BASE_URL` to run them against a deploy |
| `pnpm db:generate` | Generate a Drizzle migration from the schema |
| `pnpm db:migrate` | Apply migrations to Neon (reads `.env.local`) |
| `pnpm db:migrate:prod` | Apply migrations to the database named in the shell (no `.env` file); production runs on merge, see [docs/07-operations.md](./docs/07-operations.md) |
| `pnpm seed` | Seed dev data |

## Using the app (Phase 3)

Sign in at `/signin` (magic link — until Mailgun is configured, the link is printed to the dev server
console), or with "Sign in with WitUS" once the OIDC client is provisioned. If you already have a
WitUS session in that browser the button reads "Continue as <name>"; signing out signs you out of
every WitUS app. After sign-in you land on `/dashboard/media`: add/edit/list/detail media items, write notes
(incl. spoilers, with optional audio), link adaptations/relationships, manage creators & platforms
(`/dashboard/media/settings`), plan podcast episodes and link discussed titles
(`/dashboard/media/podcasts`), **Find** a title via Open Library / TMDB to auto-fill details,
import from a URL, **import a CSV**, and export CSV. Every `/dashboard` route is owner-gated
(redirects to `/signin?next=<the page>`, and signing in brings you back to it).

### Moving your media list from CentenarianOS (CSV import)

1. In CentenarianOS, open `/dashboard/media` and choose **Export my media (CSV)** in the "Media is
   moving to Stream.WitUS" banner (it downloads `centenarianos-media-export.csv`).
2. In Stream.WitUS, open `/dashboard/media`, choose **Import CSV**, pick the file, and select
   **Import**.
3. The dialog reports how many items were **imported**, **skipped as duplicates**, and **rejected**,
   and lists each rejected row with its row number and the reason (for example a missing title, an
   unknown `media_type`, or a date that is not `YYYY-MM-DD`). Fix those rows and import the file
   again.

Importing the same file twice is safe. A row is skipped as a duplicate when you already have an item
with the same title (trimmed, case-insensitive), media type and release year, or when it repeats an
earlier row in the same file. Deleted items do not count, so re-importing brings them back. Up to 500
rows per file; the header row needs at least `title` and `media_type`.

The importer reads Stream.WitUS's own export and CentenarianOS exports or import templates, including
CentOS's `season_number` / `episode_number` (stored as the item's season and episode) and its
`favorite` column. Columns it does not know are ignored. Categories do not carry over (CentOS exports
no category column).

### Library cards and media apps (admin)

`/dashboard/admin/library-cards` (any admin role reads it; admin and owner set statuses) is the owner's reference for
getting more public library cards without living in the service area, the programs that let one card borrow elsewhere
(Indiana's PLAC and its reciprocal borrowing covenant first), and the apps a card unlocks for movies, music, audiobooks
and ebooks (Hoopla, Kanopy, Libby and its Extras, Freegal, Qello, Craftsy, Mango, the Internet Archive, Access Video on
Demand). Each entry quotes the fee and the eligibility rule as the institution's own page put it on the date read, and
links that page; `VERIFIED` means the page was read that day, `REPORTED` means it could not be fetched and the entry
rests on a secondary account. The data is the committed `src/lib/library-cards-data.json` (`src/lib/library-cards.ts`
types and groups it; `tests/library-cards.test.ts` pins that every entry is complete, every link is https and nothing in
it is personal). The page opens by saying how the list was found (a web search for leads, then each institution's own
page) and that no AI tool is a source. The owner marks each entry Want it, Applied, Have it or Expired; the statuses are
one JSON value in `app_settings` (`library_card_track`) written through `PUT /api/admin/library-cards` and audit-logged.
Learn.WitUS's admin nav links here for the owner. Research notes: `plans/research/2026-12-09-library-cards-reciprocity-and-media-apps.md` (gitignored).

## API surface

Ported from CentenarianOS, rewritten Supabase → Drizzle through `ScopedDb`, auth swapped to Better
Auth, with the CentOS request/response contract preserved so the UI ports unchanged:
`media` (list/create) · `media/[id]` · `media/[id]/notes[/{noteId}]` · `media/[id]/relationships` ·
`media/categories[/{id}]` · `media/creators[/{id}]` · `media/platforms[/{id}]` · `media/export` ·
`media/import` (CSV; skips duplicates, returns `{ inserted, duplicates[], rejected[] }`) · `media/import-url` · `media/lookup` (Open Library / TMDB auto-metadata) ·
`media/summary` · `podcasts` (list/create) · `podcasts/[id]` (get/patch/delete) ·
`podcasts/[id]/media` (link / update-timestamp / unlink).

ReadWitUS clubs (`/dashboard/clubs`): `clubs` (list/create) · `clubs/[id]` (get/patch) ·
`clubs/[id]/members` · `clubs/[id]/reads` · `clubs/[id]/reads/[readId]/{schedule,progress,discussion}`.

Public, logged-out surfaces (read path `src/db/public.ts`): `/episodes` + `/episodes/[id]` (show
notes), `/clubs/[slug]` (club identity + reading list), `/shelf` (the owner's public media), the
`/connect` + `/pitch` forms, RSS at `/feed/episodes.xml` + `/feed/shelf.xml`, plus `/sitemap.xml` and
`/robots.txt`. Everything here surfaces only `visibility=public` (or approved) content.

## Health check (point uptime monitors here, not at `/`)

`GET /api/health` is public, unauthenticated and never cached (`force-dynamic`, `revalidate = 0`,
`Cache-Control: no-store`). `HEAD /api/health` returns the same status with no body, for monitors
that prefer it.

| Result | Status | Body |
|---|---|---|
| Database reachable | `200` | `{"ok":true,"service":"stream-witus"}` |
| Database unreachable, or slower than 4s | `503` | `{"ok":false,"error":"dependency_unavailable"}` |

**Point Better Stack (and any other uptime monitor) at `/api/health`, not at `/`.** The homepage can
return `200` from a cached or static render while Neon is down, so a green check on `/` can mean
nothing. This route runs the cheapest possible liveness query (`select 1`, `src/db/health.ts`), with
a 4-second timeout past which a hung database counts as down.

What it deliberately does **not** do:

- **It calls no third-party API**: no metadata provider, no media/streaming host, no player embed.
  A vendor outage must not turn this app's uptime monitor red, and provider errors routinely carry
  API keys and signed media URLs.
- **It reports nothing about internals**: not which providers are configured, not whether any key is
  valid, not stream or feed state. The two response bodies above are fixed literals; the failure token
  names no dependency and no cause.
- **It never echoes an error.** The failure path swallows the exception unread (driver errors can
  embed the connection string) and logs a single constant string, `[health] dependency check failed`.
  Diagnosis comes from Better Stack error monitoring, not from this public body.

## Project docs

`CLAUDE.md` (ecosystem rules + the one job), `docs/` (vision, build plan, data model, extraction map,
ecosystem integration, resolved decisions), and `plans/` (implementation plans + the operator-task
queue) are local working notes — see those for the full build context.
