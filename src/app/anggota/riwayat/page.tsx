import { requireMemberSession } from "@/lib/auth/context";
import { getMemberPortalData } from "@/features/member-portal/service";
import { HistoryList } from "@/features/member-portal/components/history-list";

export default async function MemberHistoryPage() {
  const session = await requireMemberSession();
  const data = await getMemberPortalData(session.memberId);
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold text-sundawa-text">Riwayat</h1>
      <HistoryList items={data?.history ?? []} />
    </div>
  );
}
