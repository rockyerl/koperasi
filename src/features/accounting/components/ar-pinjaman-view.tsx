"use client";

import React, { useDeferredValue, useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Badge } from "@/shared";
import { formatCurrency, formatShortDate } from "@/lib/utils";
import type { ArPinjamanSummary } from "../service";
import type { ArAgingBucket } from "../calculations";
import { postLoanCkpnProvisionAction } from "../actions";
import { Search, ArrowRight, CheckCircle2, AlertCircle, ShieldAlert } from "lucide-react";

interface ArPinjamanViewProps {
  summary: ArPinjamanSummary;
  canManage?: boolean;
}

export function ArPinjamanView({ summary, canManage = false }: ArPinjamanViewProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [search, setSearch] = useState("");
  const [agingFilter, setAgingFilter] = useState<"ALL" | ArAgingBucket>("ALL");
  const [ckpnMonth, setCkpnMonth] = useState(new Date().toISOString().slice(0, 7));
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; message: string } | null>(
    null
  );

  const deferredSearch = useDeferredValue(search);

  const filtered = useMemo(() => {
    const q = deferredSearch.trim().toLowerCase();
    return summary.rows.filter((r) => {
      const matchesSearch =
        !q ||
        r.nip.toLowerCase().includes(q) ||
        r.memberName.toLowerCase().includes(q) ||
        r.transactionCode.toLowerCase().includes(q);
      const matchesBucket = agingFilter === "ALL" || r.worstAgingBucket === agingFilter;
      return matchesSearch && matchesBucket;
    });
  }, [summary.rows, deferredSearch, agingFilter]);

  const ckpnShortfall = Math.max(0, summary.recommendedCkpnAmount - summary.currentCkpnBalance);

  const handlePostCkpn = () => {
    startTransition(async () => {
      const res = await postLoanCkpnProvisionAction(ckpnMonth);
      if (res.success) {
        setFeedback({ type: "success", message: res.message ?? "Jurnal CKPN berhasil diposting." });
        router.refresh();
      } else {
        setFeedback({ type: "error", message: res.error ?? "Gagal memposting jurnal CKPN." });
      }
    });
  };

  const renderAgingBadge = (bucket: ArAgingBucket) => {
    switch (bucket) {
      case "BELUM_JATUH_TEMPO":
        return <Badge variant="success">Lancar</Badge>;
      case "MENUNGGAK_1_30":
        return <Badge variant="warning">Menunggak 1-30 Hr</Badge>;
      case "MENUNGGAK_31_60":
        return <Badge variant="danger">Menunggak 31-60 Hr</Badge>;
      case "MENUNGGAK_LEBIH_60":
        return <Badge variant="danger">Macet &gt; 60 Hr</Badge>;
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-brand-600">
            Akuntansi / Account Receivable (AR) &amp; CKPN SAK EP
          </p>
          <h1 className="text-xl font-bold text-sundawa-text tracking-tight">
            AR Pinjaman, Umur Piutang &amp; Penyisihan CKPN
          </h1>
          <p className="text-sm text-sundawa-muted">
            Buku pembantu piutang pinjaman anggota beserta kecukupan Cadangan Kerugian Penurunan
            Nilai (CKPN) sesuai SAK EP 2025.
          </p>
        </div>

        <Link
          href="/dashboard/pinjaman/cicilan"
          className="min-h-11 inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-brand-600 text-white text-sm font-semibold hover:bg-brand-700 shadow-sm shrink-0"
        >
          <span>Konfirmasi / Import Cicilan</span>
          <ArrowRight className="w-4 h-4" aria-hidden="true" />
        </Link>
      </div>

      {feedback && (
        <div
          className={`p-4 rounded-xl text-sm flex items-start gap-3 border ${
            feedback.type === "success"
              ? "bg-emerald-50 border-emerald-200 text-emerald-800"
              : "bg-rose-50 border-rose-200 text-rose-800"
          }`}
        >
          {feedback.type === "success" ? (
            <CheckCircle2 className="w-5 h-5 shrink-0 text-emerald-600 mt-0.5" />
          ) : (
            <AlertCircle className="w-5 h-5 shrink-0 text-rose-600 mt-0.5" />
          )}
          <div className="flex-1 font-medium">{feedback.message}</div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-xs font-bold underline"
          >
            Tutup
          </button>
        </div>
      )}

      {/* Top Reconciliation & AR Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-xl p-5 border border-slate-200 shadow-sm">
          <span className="text-xs font-semibold uppercase text-slate-500 block">
            Total Sisa Piutang Pokok
          </span>
          <span className="text-2xl font-bold text-slate-900 mt-1 block tabular-nums">
            {formatCurrency(summary.totalPrincipalReceivable)}
          </span>
          <span className="text-xs text-emerald-600 font-medium mt-1 flex items-center gap-1">
            <CheckCircle2 className="w-3.5 h-3.5" />
            COA {summary.coaReceivableCode}: {formatCurrency(summary.coaReceivableBalance)}
          </span>
        </div>

        <div className="bg-white rounded-xl p-5 border border-sundawa-border shadow-sm">
          <span className="text-xs font-semibold uppercase text-sundawa-muted block">
            Estimasi Piutang Bunga Berjalan
          </span>
          <span className="text-2xl font-bold text-brand-700 mt-1 block tabular-nums">
            {formatCurrency(summary.totalInterestReceivable)}
          </span>
          <span className="text-xs text-sundawa-muted mt-1 block">
            Dari {summary.rows.length} kontrak pinjaman aktif
          </span>
        </div>

        <div className="bg-white rounded-xl p-5 border border-slate-200 shadow-sm">
          <span className="text-xs font-semibold uppercase text-slate-500 block">
            Cicilan Jatuh Tempo / Menunggak
          </span>
          <span className="text-2xl font-bold text-rose-600 mt-1 block tabular-nums">
            {formatCurrency(summary.totalOverdueAmount)}
          </span>
          <span className="text-xs text-slate-500 mt-1 block">
            Otomatis berkurang saat cicilan dikonfirmasi
          </span>
        </div>

        <div className="bg-white rounded-xl p-5 border border-slate-200 shadow-sm">
          <span className="text-xs font-semibold uppercase text-slate-500 block">
            Cadangan CKPN (COA {summary.ckpnCode})
          </span>
          <span className="text-2xl font-bold text-slate-900 mt-1 block tabular-nums">
            {formatCurrency(summary.currentCkpnBalance)}
          </span>
          <span className="text-xs text-slate-500 mt-1 block tabular-nums">
            Rekomendasi SAK EP: {formatCurrency(summary.recommendedCkpnAmount)}
          </span>
        </div>
      </div>

      {/* SAK EP CKPN 1-Click Provisioning Strip */}
      {canManage && (
        <div className="bg-brand-50/70 border border-brand-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-2.5">
            <ShieldAlert className="w-4 h-4 text-brand-700 shrink-0 mt-0.5" />
            <div>
              <p className="text-xs font-bold text-brand-800">
                Pembentukan Otomatis Penyisihan Piutang / CKPN (Permenkop UKM No. 2/2024 - SAK EP)
              </p>
              <p className="text-xs text-sundawa-muted mt-0.5">
                Dihitung dari 0,5% pokok lancar + 5% (1-30 hr) + 25% (31-60 hr) + 50% (&gt;60 hr).
                Kekurangan pembentukan saat ini:{" "}
                <strong className="text-sundawa-text tabular-nums">
                  {formatCurrency(ckpnShortfall)}
                </strong>
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <input
              type="month"
              aria-label="Periode bulan pembentukan CKPN"
              value={ckpnMonth}
              onChange={(e) => setCkpnMonth(e.target.value)}
              className="min-h-10 py-1.5 px-3 rounded-lg border border-brand-200 bg-white text-xs font-semibold text-sundawa-text"
            />
            <button
              type="button"
              disabled={isPending || ckpnShortfall <= 0}
              onClick={handlePostCkpn}
              className="min-h-10 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-brand-600 text-white text-xs font-semibold hover:bg-brand-700 disabled:opacity-50"
            >
              <span>Posting Jurnal CKPN</span>
            </button>
          </div>
        </div>
      )}

      {/* 4 AR Aging Cards (Interactive Filter) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {(
          [
            {
              key: "BELUM_JATUH_TEMPO",
              label: "Lancar (Belum Jatuh Tempo)",
              color: "border-emerald-200 bg-emerald-50/50",
            },
            {
              key: "MENUNGGAK_1_30",
              label: "Umur 1 - 30 Hari",
              color: "border-amber-200 bg-amber-50/50",
            },
            {
              key: "MENUNGGAK_31_60",
              label: "Umur 31 - 60 Hari",
              color: "border-orange-200 bg-orange-50/50",
            },
            {
              key: "MENUNGGAK_LEBIH_60",
              label: "Menunggak > 60 Hari",
              color: "border-rose-200 bg-rose-50/50",
            },
          ] as Array<{ key: ArAgingBucket; label: string; color: string }>
        ).map((b) => (
          <button
            key={b.key}
            type="button"
            onClick={() => setAgingFilter((prev) => (prev === b.key ? "ALL" : b.key))}
            className={`text-left p-4 rounded-xl border transition-colors ${b.color} ${
              agingFilter === b.key ? "ring-2 ring-brand-600" : ""
            }`}
          >
            <span className="text-xs font-semibold text-slate-600 block">{b.label}</span>
            <span className="text-lg font-bold text-slate-900 mt-1 block">
              {formatCurrency(summary.agingTotals[b.key])}
            </span>
          </button>
        ))}
      </div>

      {/* Search */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex flex-col sm:flex-row items-center justify-between gap-3">
        <div className="relative flex-1 w-full">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Cari NIP, nama anggota, atau kode pinjaman..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-10 pr-4 py-2 rounded-lg border border-slate-200 text-sm text-slate-800"
          />
        </div>
        {agingFilter !== "ALL" && (
          <button
            type="button"
            onClick={() => setAgingFilter("ALL")}
            className="text-xs font-semibold text-brand-600 hover:underline"
          >
            Reset Filter Umur Piutang
          </button>
        )}
      </div>

      {/* Sub-ledger Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-500 uppercase">
                <th className="py-3.5 px-4">No. Kontrak</th>
                <th className="py-3.5 px-4">NIP</th>
                <th className="py-3.5 px-4">Nama Anggota</th>
                <th className="py-3.5 px-4">Sisa Pokok (AR)</th>
                <th className="py-3.5 px-4">Sisa Bunga</th>
                <th className="py-3.5 px-4">Tunggakan</th>
                <th className="py-3.5 px-4">Jatuh Tempo Terdekat</th>
                <th className="py-3.5 px-4">Kualitas Piutang</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-slate-400">
                    Tidak ada data piutang pinjaman pada kriteria ini.
                  </td>
                </tr>
              ) : (
                filtered.map((row) => (
                  <tr key={row.loanId} className="hover:bg-slate-50/70">
                    <td className="py-3.5 px-4 font-mono text-xs font-semibold text-brand-700">
                      {row.transactionCode}
                    </td>
                    <td className="py-3.5 px-4 font-mono text-xs text-slate-700">{row.nip}</td>
                    <td className="py-3.5 px-4 font-semibold text-slate-900">{row.memberName}</td>
                    <td className="py-3.5 px-4 font-bold text-slate-900">
                      {formatCurrency(row.remainingPrincipal)}
                    </td>
                    <td className="py-3.5 px-4 text-slate-700">
                      {formatCurrency(row.remainingInterest)}
                    </td>
                    <td className="py-3.5 px-4 font-medium text-rose-600">
                      {formatCurrency(row.overdueAmount)}
                    </td>
                    <td className="py-3.5 px-4 text-slate-600">
                      {formatShortDate(row.nextDueDate)}
                    </td>
                    <td className="py-3.5 px-4">{renderAgingBadge(row.worstAgingBucket)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
