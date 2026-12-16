# Operations runbook

Commands BAM runs from the repository root. Nothing here prints a secret; values come from the
dashboards named, and this file never holds one.

## Production migrations

**Automatic (the usual way).** `.github/workflows/migrate-production.yml` runs `pnpm db:migrate:prod`
(`scripts/migrate.ts`, Drizzle's migrator over `@neondatabase/serverless`) on every push to `main` that
changes `src/db/migrations/**`, `scripts/migrate.ts`, `scripts/db-url.ts` or `drizzle.config.ts`, and on
demand: GitHub → Actions → **Migrate production database** → **Run workflow** (branch `main`). It reads
one repository secret, `NEON_DIRECT_URL`, and passes it to the script as `STORAGE_DATABASE_URL_UNPOOLED`,
the first name `scripts/db-url.ts` tries for migrations. Two runs never overlap
(`concurrency: migrate-production`), a missing secret fails the job with an `::error::` line naming it,
and the job summary shows the trigger, the migrate step's result, the number of rows in
`drizzle.__drizzle_migrations` before and after, the migration files in the repo and the rows in that
table. A second run applies nothing: the migrator skips every migration already recorded there.

Vercel deploys the same push in parallel, so keep migrations additive (new tables, new nullable
columns): the old code keeps working while the job runs, and pages that need a brand-new table answer
500 only until it finishes (about a minute).

Seeds stay manual: `pnpm seed` and `pnpm seed:shows` read `.env.local` and are not post-deploy steps.

**Set the secret once** (no value is pasted or printed). The Neon project is the one in the repository
variable `NEON_PROJECT_ID`: `little-brook-34749057`. Use the branch production reads
(`neon branches list --project-id little-brook-34749057` lists them; the production branch's compute
host, `ep-...`, is the host in Vercel's production `STORAGE_DATABASE_URL`). If that branch is not called
`main`, put its name in place of `main` below.

```bash
neon connection-string main --project-id little-brook-34749057 \
  | gh secret set NEON_DIRECT_URL --repo dapperAuteur/stream-witus
```

`neon connection-string` prints the direct (unpooled) string unless `--pooled` is passed; its host has
no `-pooler` in it. Add `--database-name <name> --role-name <role>` if the project has more than one. If
the CLI says its stored session was rejected, sign in again with the command it prints.

**Manual fallback** (from the repo, Neon CLI signed in; nothing written to a file):

```bash
cd /Users/bam/Code_NOiCloud/ai-builds/claude/stream-witus
git checkout main && git pull --ff-only
export STORAGE_DATABASE_URL_UNPOOLED="$(neon connection-string main --project-id little-brook-34749057)"
pnpm db:migrate:prod
unset STORAGE_DATABASE_URL_UNPOOLED
```

`pnpm db:migrate:prod` loads no `.env` file, and `STORAGE_DATABASE_URL_UNPOOLED` is the first name the
script reads, so the export decides which database is migrated (`pnpm db:migrate`, without `:prod`,
reads `.env.local`). Expected output: `Applying migrations from ./src/db/migrations …`, then
`Migrations applied.`, exit 0. With no database variable set it prints `Database URL is not set.` and
exits 1 before connecting.

**Check by query** (read-only), the migrations Neon has recorded:

```bash
psql "$(neon connection-string main --project-id little-brook-34749057)" -X -A -t \
  -c "select id, created_at from drizzle.__drizzle_migrations order by id"
```

The `created_at` of the last row equals the last entry's `when` in
`src/db/migrations/meta/_journal.json`.
