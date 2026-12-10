import Link from "next/link";
import LibraryCardTrack from "@/components/admin/LibraryCardTrack";
import { AccessDenied } from "@/components/access-denied";
import { getSettingText } from "@/lib/access";
import {
  CARD_TRACK_SETTING_KEY,
  EVIDENCE_STATUSES,
  HOW_FOUND_NOTE,
  KIND_INTRO,
  KIND_LABEL,
  LIBRARY_CARD_ENTRIES,
  LIBRARY_CARD_KINDS,
  carries,
  entriesByKind,
  entryKey,
  isIndiana,
  parseCardTrack,
  sourceList,
  type LibraryCardEntry,
} from "@/lib/library-cards";
import { canManageSettings, canView, requireAdmin } from "@/lib/session";

export const dynamic = "force-dynamic";

// Admin reference: how to get more library cards from a distance, which programs reciprocate, and
// which apps a card unlocks for movies, music and other media, with a per-entry tracking status for
// the owner. Data: src/lib/library-cards.ts. Linked from Learn.WitUS's admin nav for the owner.
export default async function LibraryCardsPage() {
  const admin = await requireAdmin(canView);
  if (!admin) return <AccessDenied what="the library cards page" />;
  const canEdit = canManageSettings(admin.role);
  const track = parseCardTrack(await getSettingText(CARD_TRACK_SETTING_KEY).catch(() => null));
  const groups = entriesByKind();
  const verified = LIBRARY_CARD_ENTRIES.filter((e) => e.status === "VERIFIED").length;
  const sources = sourceList();

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <Link href="/dashboard/admin" className="text-sm text-gray-500 hover:text-gray-900">
        ← Admin
      </Link>
      <header>
        <h1 className="text-2xl font-bold text-gray-900">Library cards and media apps</h1>
        <p className="mt-1 text-sm text-gray-600">
          Cards you can get without living there, programs that let one card borrow elsewhere, and the apps a card unlocks for
          movies, music, audiobooks and ebooks. Indiana first. Use it to find content worth tracking here.
        </p>
      </header>

      <section aria-labelledby="how-found" className="rounded-2xl border border-fuchsia-200 bg-fuchsia-50 p-4">
        <h2 id="how-found" className="text-sm font-semibold text-fuchsia-900">
          How these were found
        </h2>
        <p className="mt-1 text-sm text-fuchsia-900">{HOW_FOUND_NOTE}</p>
        <p className="mt-2 text-xs text-fuchsia-800">
          {LIBRARY_CARD_ENTRIES.length} entries, {verified} read on the institution&apos;s own page ({EVIDENCE_STATUSES[0]}),{" "}
          {LIBRARY_CARD_ENTRIES.length - verified} from secondary accounts ({EVIDENCE_STATUSES[1]}).
        </p>
      </section>

      {LIBRARY_CARD_KINDS.map((kind) => (
        <section key={kind} aria-labelledby={`kind-${kind}`} className="space-y-3">
          <div>
            <h2 id={`kind-${kind}`} className="text-lg font-semibold text-gray-900">
              {KIND_LABEL[kind]}
            </h2>
            <p className="text-sm text-gray-600">{KIND_INTRO[kind]}</p>
          </div>
          {groups[kind].length === 0 ? (
            <p className="text-sm text-gray-500">Nothing listed yet.</p>
          ) : (
            <ul className="space-y-3">
              {groups[kind].map((e) => (
                <li key={entryKey(e)}>
                  <EntryCard entry={e} track={track[entryKey(e)] ?? "none"} canEdit={canEdit} />
                </li>
              ))}
            </ul>
          )}
        </section>
      ))}

      <section aria-labelledby="sources" className="rounded-2xl border border-gray-200 bg-white p-5">
        <h2 id="sources" className="text-sm font-semibold text-gray-700">
          Sources
        </h2>
        <p className="mt-1 text-xs text-gray-500">
          One line per page read, with the date it was read. A fee or rule quoted above is the page&apos;s wording on that date.
        </p>
        <ol className="mt-2 list-decimal space-y-1 pl-5 text-xs text-gray-700">
          {sources.map((s) => (
            <li key={s.url} className="break-words">
              {s.title}. Retrieved {s.checkedOn}, from{" "}
              <a href={s.url} className="text-fuchsia-700 underline" rel="noreferrer" target="_blank">
                {s.url}
              </a>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}

function Badge({ children, tone = "gray" }: { children: React.ReactNode; tone?: "gray" | "green" | "amber" | "fuchsia" }) {
  const cls = {
    gray: "bg-gray-100 text-gray-700",
    green: "bg-green-100 text-green-800",
    amber: "bg-amber-100 text-amber-800",
    fuchsia: "bg-fuchsia-100 text-fuchsia-800",
  }[tone];
  return <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${cls}`}>{children}</span>;
}

function EntryCard({
  entry: e,
  track,
  canEdit,
}: {
  entry: LibraryCardEntry;
  track: "none" | "want" | "applied" | "have" | "expired";
  canEdit: boolean;
}) {
  return (
    <article className="rounded-2xl border border-gray-200 bg-white p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h3 className="text-base font-semibold text-gray-900">
          <a href={e.sourceUrl} className="hover:underline" rel="noreferrer" target="_blank">
            {e.name}
          </a>
        </h3>
        <div className="flex flex-wrap gap-1">
          {isIndiana(e) && <Badge tone="fuchsia">Indiana</Badge>}
          {carries(e, "movie") || carries(e, "film") || carries(e, "video") ? <Badge tone="green">Movies</Badge> : null}
          {carries(e, "music") ? <Badge tone="green">Music</Badge> : null}
          <Badge tone={e.status === "VERIFIED" ? "gray" : "amber"}>{e.status}</Badge>
        </div>
      </div>
      <p className="mt-1 text-xs text-gray-500">{e.jurisdiction}</p>
      <dl className="mt-3 grid grid-cols-1 gap-x-6 gap-y-2 text-sm sm:grid-cols-[max-content_1fr]">
        <dt className="font-medium text-gray-600">Who qualifies</dt>
        <dd className="text-gray-800">{e.whoQualifies}</dd>
        <dt className="font-medium text-gray-600">Fee</dt>
        <dd className="text-gray-800">{e.fee}</dd>
        <dt className="font-medium text-gray-600">How to apply</dt>
        <dd className="text-gray-800">{e.howToApply}</dd>
        {e.unlocks.length > 0 && (
          <>
            <dt className="font-medium text-gray-600">{e.kind === "app" ? "Offered by" : "Unlocks"}</dt>
            <dd className="text-gray-800">{e.unlocks.join(", ")}</dd>
          </>
        )}
        {e.mediaTypes.length > 0 && (
          <>
            <dt className="font-medium text-gray-600">Media</dt>
            <dd className="text-gray-800">{e.mediaTypes.join(", ")}</dd>
          </>
        )}
        {e.notes && (
          <>
            <dt className="font-medium text-gray-600">Notes</dt>
            <dd className="text-gray-800">{e.notes}</dd>
          </>
        )}
      </dl>
      <p className="mt-3 text-xs text-gray-500 break-words">
        Source: {e.sourceTitle}, read {e.checkedOn}.{" "}
        <a href={e.sourceUrl} className="text-fuchsia-700 underline" rel="noreferrer" target="_blank">
          Open the page
        </a>
      </p>
      <div className="mt-3">
        <LibraryCardTrack entryKey={entryKey(e)} name={e.name} initial={track} canEdit={canEdit} />
      </div>
    </article>
  );
}
