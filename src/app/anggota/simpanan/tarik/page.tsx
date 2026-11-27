import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { requireMemberSession } from "@/lib/auth/context";
import { getMemberPortalData } from "@/features/member-portal/service";
import { WithdrawForm } from "@/features/member-portal/components/withdraw-form";

export default async function WithdrawPage() {
  const session = await requireMemberSession();
  const data = await getMemberPortalData(session.memberId);
  return (
    <div className="space-y-5">
      <Link
        href="/anggota/simpanan"
        className="inline-flex items-center gap-1 text-sm text-sundawa-muted min-h-11"
      >
        <ChevronLeft className="w-4 h-4" aria-hidden="true" /> Kembali
      </Link>
      <h1 className="text-xl font-bold text-sundawa-text">Tarik Simpanan</h1>
      {data && data.bankAccounts.length > 0 ? (
        <WithdrawForm
          banks={data.bankAccounts}
          available={data.savings.availableSukarelaToWithdraw}
        />
      ) : (
        <p className="text-sm text-sundawa-muted">
          Tambahkan rekening bank terlebih dahulu di menu Akun, Informasi Bank.
        </p>
      )}
    </div>
  );
}
