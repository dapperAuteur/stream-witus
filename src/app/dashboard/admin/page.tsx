import Link from "next/link";
import AdminPanel from "@/components/admin/AdminPanel";
import AuditPanel from "@/components/admin/AuditPanel";
import FlagsPanel from "@/components/admin/FlagsPanel";
import HealthPanel from "@/components/admin/HealthPanel";
import InboxPanel from "@/components/admin/InboxPanel";
import MembersPanel from "@/components/admin/MembersPanel";
import OutboxPanel from "@/components/admin/OutboxPanel";
import StatsPanel from "@/components/admin/StatsPanel";
import { canManageSettings, canManageUsers, canModerate, getAdminUser } from "@/lib/session";
import { AccessDenied } from "@/components/access-denied";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const admin = await getAdminUser();
  // Signed in (the dashboard layout guarantees it) but not an admin: a 403 in the shell.
  if (!admin) return <AccessDenied what="the admin dashboard" />;
  const { role } = admin;

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Admin</h1>
          <p className="text-sm text-gray-500 mt-0.5">Signed in as {admin.email} · role: {role}.</p>
        </div>
        <Link href="/dashboard/admin/roadmap" className="text-sm text-fuchsia-600 hover:underline shrink-0 mt-1">
          Roadmap →
        </Link>
      </div>

      <StatsPanel />
      <HealthPanel />

      {canModerate(role) && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Link href="/dashboard/admin/episodes"
            className="block bg-white border border-gray-200 rounded-2xl p-5 hover:border-fuchsia-300 transition">
            <h2 className="text-sm font-semibold text-gray-700">Podcast episodes →</h2>
            <p className="text-xs text-gray-500 mt-0.5">Import from Disctopia, manage, publish/unpublish.</p>
          </Link>
          <Link href="/dashboard/admin/moderation"
            className="block bg-white border border-gray-200 rounded-2xl p-5 hover:border-fuchsia-300 transition">
            <h2 className="text-sm font-semibold text-gray-700">Moderation →</h2>
            <p className="text-xs text-gray-500 mt-0.5">Feature public clubs; take down discussion posts.</p>
          </Link>
        </div>
      )}

      <Link href="/dashboard/admin/library-cards"
        className="block bg-white border border-gray-200 rounded-2xl p-5 hover:border-fuchsia-300 transition">
        <h2 className="text-sm font-semibold text-gray-700">Library cards and media apps →</h2>
        <p className="text-xs text-gray-500 mt-0.5">Cards you can get from a distance, reciprocity programs, and the apps they unlock for movies and music. Track which you hold.</p>
      </Link>

      <InboxPanel />
      <OutboxPanel />

      {canManageSettings(role) && <FlagsPanel />}
      {canManageSettings(role) && <AdminPanel ownerId={admin.id} />}
      {canManageUsers(role) && <MembersPanel />}

      <AuditPanel />
    </div>
  );
}
