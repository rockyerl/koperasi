"use client";

import React, { useDeferredValue, useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Badge } from "@/shared";
import { formatCurrency } from "@/lib/utils";
import type { ApSimpananSummary } from "../service";
import { postMonthlySavingsInterestAccrualAction } from "../actions";
import { Search, Calculator, ArrowRight, CheckCircle2, AlertCircle, Download } from "lucide-react";

interface ApSimpananViewProps {
  summary: ApSimpananSummary;
  canManage: boolean;
}

export function ApSimpananView({ summary, canManage }: ApSimpananViewProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [search, setSearch] = useState("");
  const [accrualMonth, setAccrualMonth] = useState(new Date().toISOString().slice(0, 7));
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; message: string } | null>(
    null
  );

  const deferredSearch = useDeferredValue(search);

  const filtered = useMemo(() => {
    const q = deferredSearch.trim().toLowerCase();
    return summary.rows.filter(
      (r) => !q || r.nip.toLowerCase().includes(q) || r.memberName.toLowerCase().includes(q)
    );
  }, [summary.rows, deferredSearch]);

  const handlePostAccrual = () => {
    startTransition(async () => {
      const res = await postMonthlySavingsInterestAccrualAction(accrualMonth);
      if (res.success) {
        setFeedback({ type: "success", message: res.message ?? "Akrual bunga diposting." });
        router.refresh();
      } else {
        setFeedback({ type: "error", message: res.error ?? "Gagal memposting akrual bunga." });
      }
    });
  };

  const handleExportEbupotCsv = () => {
    const header = [
      "Periode Pajak",
      "NIP",
      "Nama Anggota",
      "Bunga Simpanan Bruto",
      "Tarif PP 15/2009",
      "PPh Final Pasal 4(2)",
      "Bunga Bersih Anggota",
    ];
    const lines = summary.rows
      .filter((r) => r.estimatedMonthlyInterest > 0)
      .map((r) => {
        const tariff = r.estimatedMonthlyInterest > 240_000 ? "10%" : "0%";
        const net = Math.max(0, r.estimatedMonthlyInterest - r.estimatedMonthlyTaxPph42);
        return [
          accrualMonth,
          r.nip,
          r.memberName,
          String(r.estimatedMonthlyInterest),
          tariff,
          String(r.estimatedMonthlyTaxPph42),
          String(net),
        ]
          .map((v) => `"${v.replaceAll('"', '""')}"`)
          .join(",");
      });
    const blob = new Blob([[header.join(","), ...lines].join("\n")], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `ebupot-pph42-bunga-simpanan-${accrualMonth}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-brand-600">
            Akuntansi / Sub-Buku Besar Simpanan (SAK EP)
          </p>
          <h1 className="text-xl font-bold text-sundawa-text tracking-tight">
            AP Simpanan Sukarela &amp; Modal Anggota
          </h1>
          <p className="text-sm text-sundawa-muted">
            Rekonsiliasi Simpanan Pokok &amp; Wajib (Ekuitas Anggota SAK EP), Simpanan Sukarela
            (Kewajiban Likuid), serta estimasi PPh Final PP 15/2009.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            href="/dashboard/approval/penarikan"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-slate-700 text-xs font-semibold hover:bg-slate-50"
          >
            <span>Proses Penarikan</span>
            <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
          </Link>
          <Link
            href="/dashboard/simpanan/shu"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-slate-700 text-xs font-semibold hover:bg-slate-50"
          >
            <span>Distribusi SHU</span>
            <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
          </Link>
        </div>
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

      {/* SAK EP Summary Strip (4 Cards) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-xl p-5 border border-sundawa-border shadow-sm">
          <span className="text-xs font-semibold uppercase text-sundawa-muted block">
            Modal Anggota (Pokok + Wajib)
          </span>
          <span className="text-2xl font-bold text-sundawa-text mt-1 block tabular-nums">
            {formatCurrency(summary.totalEquitySavings)}
          </span>
          <span className="text-xs text-sundawa-muted mt-1 block tabular-nums">
            COA Ekuitas (3110): {formatCurrency(summary.coaEquitySavingsBalance)}
          </span>
        </div>

        <div className="bg-white rounded-xl p-5 border border-sundawa-border shadow-sm">
          <span className="text-xs font-semibold uppercase text-sundawa-muted block">
            Kewajiban Simpanan Sukarela
          </span>
          <span className="text-2xl font-bold text-brand-700 mt-1 block tabular-nums">
            {formatCurrency(summary.totalSukarela)}
          </span>
          <span className="text-xs text-sundawa-muted mt-1 block tabular-nums">
            COA Kewajiban (2110-03): {formatCurrency(summary.coaSavingsLiabilityBalance)}
          </span>
        </div>

        <div className="bg-white rounded-xl p-5 border border-sundawa-border shadow-sm">
          <span className="text-xs font-semibold uppercase text-sundawa-muted block">
            Antrean Penarikan &amp; SHU
          </span>
          <span className="text-2xl font-bold text-amber-700 mt-1 block tabular-nums">
            {formatCurrency(summary.totalPendingWithdrawals + summary.totalPendingShu)}
          </span>
          <span className="text-xs text-sundawa-muted mt-1 block">
            Cair: {formatCurrency(summary.totalPendingWithdrawals)} · SHU:{" "}
            {formatCurrency(summary.totalPendingShu)}
          </span>
        </div>

        <div className="bg-white rounded-xl p-5 border border-sundawa-border shadow-sm">
          <span className="text-xs font-semibold uppercase text-sundawa-muted block">
            Estimasi PPh Final 4(2) 10%
          </span>
          <span className="text-2xl font-bold text-sundawa-text mt-1 block tabular-nums">
            {formatCurrency(summary.estimatedMonthlyTaxPph42)}
          </span>
          <span className="text-xs text-sundawa-muted mt-1 block">
            PP 15/2009 (bebas pajak s/d Rp240rb/bln)
          </span>
        </div>
      </div>

      {/* 1-Click Auto Accrual Strip */}
      {canManage && (
        <div className="bg-brand-50/70 border border-brand-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-xs font-bold text-brand-700">
              Otomatisasi Akrual Bunga Simpanan Bulanan
            </p>
            <p className="text-xs text-sundawa-muted mt-0.5">
              Estimasi beban bunga simpanan bulan ini berdasarkan tarif di menu Pengaturan Bunga:{" "}
              <strong className="text-sundawa-text tabular-nums">
                {formatCurrency(summary.estimatedMonthlyInterestAccrual)}
              </strong>
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleExportEbupotCsv}
              className="min-h-10 inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-brand-200 bg-white text-brand-700 text-xs font-semibold hover:bg-brand-50"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span>CSV e-Bupot PPh 4(2)</span>
            </button>
            <input
              type="month"
              aria-label="Periode bulan akrual bunga simpanan"
              value={accrualMonth}
              onChange={(e) => setAccrualMonth(e.target.value)}
              className="min-h-10 py-1.5 px-3 rounded-lg border border-brand-200 bg-white text-xs font-semibold text-sundawa-text"
            />
            <button
              type="button"
              disabled={isPending || summary.estimatedMonthlyInterestAccrual <= 0}
              onClick={handlePostAccrual}
              className="min-h-10 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-brand-600 text-white text-xs font-semibold hover:bg-brand-700 disabled:opacity-50"
            >
              <Calculator className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Posting Jurnal Akrual &amp; PPh 4(2)</span>
            </button>
          </div>
        </div>
      )}

      {/* Search */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
        <div className="relative max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Cari NIP atau nama anggota..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-10 pr-4 py-2 rounded-lg border border-slate-200 text-sm text-slate-800"
          />
        </div>
      </div>

      {/* Sub-ledger Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-500 uppercase">
                <th className="py-3.5 px-4">NIP</th>
                <th className="py-3.5 px-4">Nama Anggota</th>
                <th className="py-3.5 px-4">Pokok (Ekuitas)</th>
                <th className="py-3.5 px-4">Wajib (Ekuitas)</th>
                <th className="py-3.5 px-4">Sukarela (AP)</th>
                <th className="py-3.5 px-4">Total Simpanan</th>
                <th className="py-3.5 px-4">Antrean Cair / SHU</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((row) => (
                <tr key={row.memberId} className="hover:bg-slate-50/70">
                  <td className="py-3.5 px-4 font-mono text-xs text-slate-700">{row.nip}</td>
                  <td className="py-3.5 px-4 font-semibold text-slate-900">{row.memberName}</td>
                  <td className="py-3.5 px-4 text-slate-700">{formatCurrency(row.pokokBalance)}</td>
                  <td className="py-3.5 px-4 text-slate-700">{formatCurrency(row.wajibBalance)}</td>
                  <td className="py-3.5 px-4 text-slate-700">
                    {formatCurrency(row.sukarelaBalance)}
                  </td>
                  <td className="py-3.5 px-4 font-bold text-slate-900">
                    {formatCurrency(row.totalSavingsLiability)}
                  </td>
                  <td className="py-3.5 px-4">
                    {row.pendingWithdrawalAmount + row.pendingShuAmount > 0 ? (
                      <Badge variant="warning">
                        {formatCurrency(row.pendingWithdrawalAmount + row.pendingShuAmount)}
                      </Badge>
                    ) : (
                      <Badge variant="default">Nihil</Badge>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
