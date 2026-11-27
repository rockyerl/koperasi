import Link from "next/link";
import { ArrowDownToLine, ArrowUpFromLine } from "lucide-react";
import { requireMemberSession } from "@/lib/auth/context";
import { getMemberPortalData } from "@/features/member-portal/service";
import { idr } from "@/features/member-portal/format";

export default async function MemberSavingsPage() {
  const session = await requireMemberSession();
  const data = await getMemberPortalData(session.memberId);
  if (!data) return <p className="text-sm">Data anggota tidak ditemukan.</p>;
  const s = data.savings;
  const recent = data.history
    .filter((h) => h.category === "SIMPANAN_MASUK" || h.category === "PENARIKAN")
    .slice(0, 5);

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-bold text-sundawa-text">Simpanan</h1>

      <section aria-label="Saldo simpanan" className="space-y-3">
        {[
          { l: "Simpanan Pokok", v: s.pokok },
          { l: "Simpanan Wajib", v: s.wajib },
          { l: "Simpanan Sukarela", v: s.sukarelaConfirmed },
        ].map((c) => (
          <div key={c.l} className="rounded-2xl bg-sundawa-navy p-5 sundawa-dark-surface">
            <p className="text-xs text-slate-300">{c.l}</p>
            <p className="text-2xl font-bold text-white tabular-nums">{idr(c.v)}</p>
          </div>
        ))}
        <p className="text-xs text-sundawa-muted tabular-nums">
          Menunggu verifikasi: {idr(s.pendingDeposits)} &middot; Penarikan diproses:{" "}
          {idr(s.pendingWithdrawals)}
        </p>
      </section>

      <div className="grid grid-cols-2 gap-3">
        <Link
          href="/anggota/simpanan/tarik"
          className="min-h-12 rounded-lg border border-brand-600 text-brand-700 text-sm font-semibold flex items-center justify-center gap-2"
        >
          <ArrowUpFromLine className="w-4 h-4" aria-hidden="true" /> Tarik
        </Link>
        <Link
          href="/anggota/simpanan/tambah"
          className="min-h-12 rounded-lg bg-brand-600 text-white text-sm font-semibold flex items-center justify-center gap-2"
        >
          <ArrowDownToLine className="w-4 h-4" aria-hidden="true" /> Tambah
        </Link>
      </div>

      <section aria-label="Transaksi terbaru" className="space-y-2">
        <div className="flex justify-between items-center">
          <h2 className="text-sm font-bold text-sundawa-text">Transaksi</h2>
          <Link href="/anggota/riwayat" className="text-xs text-sundawa-muted underline">
            Lihat semua
          </Link>
        </div>
        <ul className="space-y-2">
          {recent.map((h) => (
            <li
              key={h.id}
              className="bg-white rounded-xl border border-sundawa-border p-4 flex justify-between"
            >
              <div>
                <p className="text-sm font-semibold">{h.title}</p>
                <p className="text-xs text-sundawa-muted">
                  {h.subtitle} &middot; {h.date}
                </p>
              </div>
              <p
                className={`text-sm font-bold tabular-nums ${h.isOutflow ? "text-rose-700" : "text-emerald-700"}`}
              >
                {h.isOutflow ? "-" : "+"}
                {idr(h.amount)}
              </p>
            </li>
          ))}
          {recent.length === 0 && (
            <li className="text-sm text-sundawa-muted">Belum ada transaksi.</li>
          )}
        </ul>
      </section>
    </div>
  );
}
