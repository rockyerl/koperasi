import Link from "next/link";
import { requireMemberSession } from "@/lib/auth/context";
import { getMemberPortalData } from "@/features/member-portal/service";
import { LoanForm } from "@/features/member-portal/components/loan-form";
import { SettlementButton } from "@/features/member-portal/components/settlement-button";
import { idr } from "@/features/member-portal/format";

export default async function MemberLoansPage() {
  const session = await requireMemberSession();
  const data = await getMemberPortalData(session.memberId);
  if (!data) return <p className="text-sm">Data anggota tidak ditemukan.</p>;

  const { activeLoan, allLoans, bankAccounts, loanPolicy, settlements } = data;
  const pending = allLoans.find((l) => l.status === "PENDING_APPROVAL");
  const pendingSettlement = settlements.find((s) => s.approvalStatus === "PENDING");

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-bold text-sundawa-text">Pinjaman</h1>

      {activeLoan && (
        <section
          aria-label="Pinjaman aktif"
          className="bg-white rounded-xl border border-sundawa-border p-4 space-y-4"
        >
          <div className="flex justify-between items-center">
            <h2 className="text-sm font-bold text-brand-700">{activeLoan.transactionCode}</h2>
            <span className="text-xs font-semibold px-3 py-1 rounded-full bg-emerald-600 text-white">
              Aktif
            </span>
          </div>
          <dl className="grid grid-cols-2 gap-3 text-sm tabular-nums">
            <div>
              <dt className="text-xs text-sundawa-muted">Pokok Pinjaman</dt>
              <dd className="font-bold">{idr(activeLoan.approvedAmount)}</dd>
            </div>
            <div>
              <dt className="text-xs text-sundawa-muted">Sisa Pinjaman</dt>
              <dd className="font-bold">{idr(activeLoan.remainingPrincipal)}</dd>
            </div>
            <div>
              <dt className="text-xs text-sundawa-muted">Tenor</dt>
              <dd className="font-bold">
                {activeLoan.paidCount}/{activeLoan.tenorMonths} Bulan
              </dd>
            </div>
            <div>
              <dt className="text-xs text-sundawa-muted">Jatuh Tempo</dt>
              <dd className="font-bold">{activeLoan.nextDueDate ?? "-"}</dd>
            </div>
          </dl>
          <details className="text-sm">
            <summary className="min-h-11 flex items-center font-semibold text-brand-700">
              Jadwal cicilan
            </summary>
            <ul className="divide-y divide-sundawa-border tabular-nums">
              {activeLoan.installments.map((i) => (
                <li key={i.id} className="py-2 flex justify-between text-xs">
                  <span>
                    #{i.installmentNumber} &middot; {i.dueDate}
                  </span>
                  <span>
                    {idr(i.totalAmount)} &middot; {i.status === "CONFIRMED" ? "Lunas" : "Belum"}
                  </span>
                </li>
              ))}
            </ul>
          </details>
          {pendingSettlement ? (
            <p className="text-xs text-sundawa-muted">
              Pengajuan pelunasan dipercepat sedang diproses ({idr(pendingSettlement.totalPayment)}
              ).
            </p>
          ) : (
            <SettlementButton
              loanId={activeLoan.id}
              remaining={activeLoan.remainingPrincipal}
              banks={bankAccounts}
            />
          )}
        </section>
      )}

      {pending && (
        <p className="rounded-xl bg-amber-50 border border-amber-200 p-4 text-sm text-amber-900">
          Pengajuan {pending.transactionCode} sebesar {idr(pending.requestedAmount)} sedang menunggu
          persetujuan Pengurus.
        </p>
      )}

      {!pending && bankAccounts.length > 0 && (
        <section aria-label="Ajukan pinjaman" className="space-y-3">
          <h2 className="text-base font-bold text-sundawa-text">Ajukan Pinjaman Baru</h2>
          <LoanForm
            banks={bankAccounts}
            annualRate={loanPolicy.annualInterestRate}
            method={loanPolicy.interestMethod}
            dsrCapacity={loanPolicy.remainingDsrCapacity}
          />
        </section>
      )}
      {bankAccounts.length === 0 && (
        <p className="text-sm text-sundawa-muted">
          Tambahkan rekening bank terlebih dahulu di menu Akun.
        </p>
      )}

      <Link href="/anggota/riwayat" className="text-xs text-sundawa-muted underline">
        Lihat riwayat transaksi
      </Link>
    </div>
  );
}
