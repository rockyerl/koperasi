import { requireMemberSession } from "@/lib/auth/context";
import { getMemberPortalData } from "@/features/member-portal/service";
import { AccountPanel } from "@/features/member-portal/components/account-panel";
import { formatShortDate } from "@/lib/utils";

export default async function MemberAccountPage() {
  const session = await requireMemberSession();
  const data = await getMemberPortalData(session.memberId);
  if (!data) return <p className="text-sm">Data anggota tidak ditemukan.</p>;

  return (
    <div className="space-y-6">
      <header className="flex items-center gap-4">
        <div
          aria-hidden="true"
          className="w-14 h-14 rounded-full bg-sundawa-navy text-sundawa-gold font-bold text-xl flex items-center justify-center"
        >
          {data.profile.name.slice(0, 1)}
        </div>
        <div>
          <h1 className="text-lg font-bold text-sundawa-text">{data.profile.name}</h1>
          <p className="text-xs text-sundawa-muted">
            Tanggal bergabung: {formatShortDate(data.profile.joinedAt)}
          </p>
        </div>
      </header>
      <AccountPanel data={data} />
    </div>
  );
}
