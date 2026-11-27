import Link from "next/link";
import { Bell, FileText, Landmark, Wallet } from "lucide-react";
import { requireMemberSession } from "@/lib/auth/context";
import { getMemberPortalData } from "@/features/member-portal/service";
import { idr } from "@/features/member-portal/format";

export default async function MemberHomePage() {
  const session = await requireMemberSession();
  const data = await getMemberPortalData(session.memberId);
  if (!data) return <p className="text-sm">Data anggota tidak ditemukan.</p>;

  const { profile, savings, activeLoan, allLoans } = data;
  const pending = allLoans.find((l) => l.status === "PENDING_APPROVAL");

  return (
    <div className="space-y-6">
      <header className="flex items-start justify-between">
        <div>
          <h1 className="text-xl font-bold text-sundawa-text">Halo, {profile.name}</h1>
          <p className="text-sm text-sundawa-muted tabular-nums">ID: {profile.nip}</p>
        </div>
        <span className="w-9 h-9 rounded-lg bg-white border border-sundawa-border flex items-center justify-center">
          <Bell className="w-5 h-5 text-sundawa-muted" aria-hidden="true" />
        </span>
      </header>

      <section aria-label="Ringkasan saldo" className="flex gap-3 overflow-x-auto pb-1 snap-x">
        <Card
          tone="bg-emerald-100"
          icon={<Wallet className="w-6 h-6" aria-hidden="true" />}
          title="Simpanan Sukarela"
          value={idr(savings.sukarelaConfirmed)}
        >
          <p className="text-xs text-sundawa-muted">
            Bunga: {savings.sukarelaAnnualRatePercent}%/thn
          </p>
          <p className="text-xs text-sundawa-muted">
            Estimasi/bln: {idr(savings.estimatedMonthlyInterest)}
          </p>
        </Card>
        <Card
          tone="bg-amber-100"
          icon={<Landmark className="w-6 h-6" aria-hidden="true" />}
          title="Pinjaman"
          value={idr(activeLoan?.remainingPrincipal ?? 0)}
        >
          <p className="text-xs text-sundawa-muted">Jatuh tempo:</p>
          <p className="text-xs text-sundawa-muted tabular-nums">
            {activeLoan?.nextDueDate ?? "-"}
          </p>
        </Card>
        <Card
          tone="bg-brand-100"
          icon={<FileText className="w-6 h-6" aria-hidden="true" />}
          title="Pokok + Wajib"
          value={idr(savings.pokok + savings.wajib)}
        >
          <p className="text-xs text-sundawa-muted">
            SHU diterima: {idr(savings.totalConfirmedShu)}
          </p>
        </Card>
      </section>

      <div className="grid grid-cols-2 gap-3">
        <Link
          href="/anggota/simpanan"
          className="min-h-12 rounded-lg bg-brand-600 text-white text-sm font-semibold flex items-center justify-center"
        >
          Simpanan
        </Link>
        <Link
          href="/anggota/pinjaman"
          className="min-h-12 rounded-lg bg-sundawa-navy text-sundawa-gold text-sm font-semibold flex items-center justify-center"
        >
          Pinjaman
        </Link>
      </div>

      <section
        aria-label="Cicilan bulan ini"
        className="bg-white rounded-xl border border-sundawa-border p-4 space-y-3"
      >
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-brand-700">Pinjaman</h2>
          <span
            className={`text-xs font-semibold px-3 py-1 rounded-full ${
              activeLoan
                ? "bg-emerald-600 text-white"
                : pending
                  ? "bg-amber-100 text-amber-900"
                  : "bg-slate-100 text-sundawa-muted"
            }`}
          >
            {activeLoan ? "Aktif" : pending ? "Menunggu" : "Tidak ada"}
          </span>
        </div>
        {activeLoan ? (
          <dl className="grid grid-cols-2 gap-3 text-sm tabular-nums">
            <Stat k="Pokok Pinjaman" v={idr(activeLoan.approvedAmount)} />
            <Stat k="Sisa Pinjaman" v={idr(activeLoan.remainingPrincipal)} />
            <Stat k="Tenor" v={`${activeLoan.tenorMonths} Bulan`} />
            <Stat
              k="Cicilan Berikutnya"
              v={`${idr(activeLoan.nextDueAmount)} (${activeLoan.nextDueDate ?? "-"})`}
            />
          </dl>
        ) : (
          <p className="text-sm text-sundawa-muted">Tidak ada cicilan bulan ini.</p>
        )}
      </section>
    </div>
  );
}

function Card({
  tone,
  icon,
  title,
  value,
  children,
}: {
  tone: string;
  icon: React.ReactNode;
  title: string;
  value: string;
  children: React.ReactNode;
}) {
  return (
    <div className={`${tone} snap-start shrink-0 w-44 rounded-2xl p-4 space-y-4 text-sundawa-text`}>
      {icon}
      <div>
        <p className="text-xs text-sundawa-muted">{title}</p>
        <p className="text-lg font-bold tabular-nums">{value}</p>
      </div>
      <div>{children}</div>
    </div>
  );
}

function Stat({ k, v }: { k: string; v: string }) {
  return (
    <div>
      <dt className="text-xs text-sundawa-muted">{k}</dt>
      <dd className="font-bold text-sundawa-text">{v}</dd>
    </div>
  );
}
