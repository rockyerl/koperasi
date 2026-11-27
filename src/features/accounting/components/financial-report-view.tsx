"use client";

import React, { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Badge } from "@/shared";
import { formatCurrency } from "@/lib/utils";
import type { AccountingPeriod } from "@/db/schema";
import {
  signedBalanceSheetAmount,
  type BalanceSheetSummary,
  type CashFlowSummary,
  type EquityChangesSummary,
  type IncomeStatementSummary,
  type TrialBalanceSummary,
} from "../calculations";
import { toggleAccountingPeriodLockAction } from "../actions";
import { Download, Lock, Unlock, CheckCircle2, AlertCircle } from "lucide-react";

interface FinancialReportViewProps {
  mode: "TRIAL_BALANCE" | "INCOME_STATEMENT" | "BALANCE_SHEET" | "EQUITY_CHANGES" | "CASH_FLOW";
  trialBalance: TrialBalanceSummary;
  incomeStatement: IncomeStatementSummary;
  balanceSheet: BalanceSheetSummary;
  equityChanges?: EquityChangesSummary;
  cashFlow?: CashFlowSummary;
  periods: AccountingPeriod[];
  canManage: boolean;
}

const REPORT_TABS = [
  { mode: "TRIAL_BALANCE", label: "Neraca Saldo", href: "/dashboard/akuntansi/neraca-saldo" },
  { mode: "INCOME_STATEMENT", label: "Laba Rugi (PHU)", href: "/dashboard/akuntansi/laba-rugi" },
  { mode: "BALANCE_SHEET", label: "Neraca (Posisi Keuangan)", href: "/dashboard/akuntansi/neraca" },
  {
    mode: "EQUITY_CHANGES",
    label: "Perubahan Ekuitas",
    href: "/dashboard/akuntansi/perubahan-ekuitas",
  },
  { mode: "CASH_FLOW", label: "Arus Kas (SAK EP)", href: "/dashboard/akuntansi/arus-kas" },
] as const;

export function FinancialReportView({
  mode,
  trialBalance,
  incomeStatement,
  balanceSheet,
  equityChanges,
  cashFlow,
  periods,
  canManage,
}: FinancialReportViewProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [periodMonth, setPeriodMonth] = useState(new Date().toISOString().slice(0, 7));
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; message: string } | null>(
    null
  );

  const currentPeriodRow = periods.find((p) => p.periodMonth === periodMonth);
  const isCurrentLocked = Boolean(currentPeriodRow?.isClosed);

  const handleToggleLock = () => {
    startTransition(async () => {
      const res = await toggleAccountingPeriodLockAction(periodMonth, !isCurrentLocked);
      if (res.success) {
        setFeedback({ type: "success", message: res.message ?? "Status periode diperbarui." });
        router.refresh();
      } else {
        setFeedback({ type: "error", message: res.error ?? "Gagal mengubah status periode." });
      }
    });
  };

  const handleExportCsv = () => {
    let lines: string[] = [];
    let filename = "laporan.csv";

    if (mode === "TRIAL_BALANCE") {
      filename = `neraca-saldo-${periodMonth}.csv`;
      lines = [
        "Kode Akun,Nama Akun,Saldo Awal Debit,Saldo Awal Kredit,Mutasi Debit,Mutasi Kredit,Saldo Akhir Debit,Saldo Akhir Kredit",
        ...trialBalance.rows.map(
          (r) =>
            `"${r.code}","${r.name}",${r.openingDebit},${r.openingCredit},${r.periodDebit},${r.periodCredit},${r.endingDebit},${r.endingCredit}`
        ),
      ];
    } else if (mode === "INCOME_STATEMENT") {
      filename = `laba-rugi-phu-${periodMonth}.csv`;
      lines = [
        "Kelompok,Kode Akun,Nama Akun,Nominal",
        ...incomeStatement.revenues.map(
          (r) => `"PENDAPATAN","${r.code}","${r.name}",${r.netBalance}`
        ),
        ...incomeStatement.expenses.map((r) => `"BEBAN","${r.code}","${r.name}",${r.netBalance}`),
        `"SHU TAHUN BERJALAN","","Sisa Hasil Usaha Bersih",${incomeStatement.netShu}`,
      ];
    } else if (mode === "EQUITY_CHANGES" && equityChanges) {
      filename = `perubahan-ekuitas-sak-ep-${periodMonth}.csv`;
      lines = [
        "Kode Akun,Komponen Ekuitas,Saldo Awal,Penambahan,Pengurangan,Saldo Akhir",
        ...equityChanges.rows.map(
          (r) =>
            `"${r.code}","${r.name}",${r.openingBalance},${r.additions},${r.deductions},${r.endingBalance}`
        ),
        `"SHU-BERJALAN","SHU Tahun Berjalan",0,${Math.max(0, equityChanges.currentYearShu)},${Math.max(0, -equityChanges.currentYearShu)},${equityChanges.currentYearShu}`,
        `"TOTAL","Total Ekuitas Koperasi",${equityChanges.totalOpeningEquity},${equityChanges.totalAdditions},${equityChanges.totalDeductions},${equityChanges.totalEndingEquity}`,
      ];
    } else if (mode === "CASH_FLOW" && cashFlow) {
      filename = `arus-kas-sak-ep-${periodMonth}.csv`;
      lines = [
        "Aktivitas,Kode Akun,Uraian Arus Kas,Kas Masuk,Kas Keluar,Arus Kas Bersih",
        ...cashFlow.operatingItems.map(
          (i) =>
            `"OPERASI","${i.accountCode}","${i.label}",${i.inflow},${i.outflow},${i.netCashFlow}`
        ),
        ...cashFlow.investingItems.map(
          (i) =>
            `"INVESTASI","${i.accountCode}","${i.label}",${i.inflow},${i.outflow},${i.netCashFlow}`
        ),
        ...cashFlow.financingItems.map(
          (i) =>
            `"PENDANAAN","${i.accountCode}","${i.label}",${i.inflow},${i.outflow},${i.netCashFlow}`
        ),
        `"RINGKASAN","","Saldo Kas & Bank Awal",0,0,${cashFlow.openingCashBalance}`,
        `"RINGKASAN","","Kenaikan/Penurunan Kas Bersih",0,0,${cashFlow.netCashChange}`,
        `"RINGKASAN","","Saldo Kas & Bank Akhir",0,0,${cashFlow.endingCashBalance}`,
      ];
    } else {
      filename = `neraca-sak-ep-${periodMonth}.csv`;
      lines = [
        "Kelompok,Kode Akun,Nama Akun,Nominal",
        ...balanceSheet.assets.map(
          (r) => `"ASET","${r.code}","${r.name}",${signedBalanceSheetAmount(r)}`
        ),
        ...balanceSheet.liabilities.map(
          (r) => `"KEWAJIBAN","${r.code}","${r.name}",${signedBalanceSheetAmount(r)}`
        ),
        ...balanceSheet.equities.map(
          (r) => `"EKUITAS","${r.code}","${r.name}",${signedBalanceSheetAmount(r)}`
        ),
        `"EKUITAS","SHU-BERJALAN","SHU Tahun Berjalan",${balanceSheet.currentYearShu}`,
      ];
    }

    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const headerMeta =
    mode === "TRIAL_BALANCE"
      ? {
          breadcrumb: "Akuntansi / Laporan SAK EP / Neraca Saldo",
          title: "Neraca Saldo (Trial Balance)",
          subtitle:
            "Rekapitulasi saldo awal, mutasi Debit/Kredit, dan saldo akhir seluruh akun COA KSP.",
        }
      : mode === "INCOME_STATEMENT"
        ? {
            breadcrumb: "Akuntansi / Laporan SAK EP / Laba Rugi (PHU)",
            title: "Perhitungan Hasil Usaha (PHU) KSP",
            subtitle:
              "Laporan surplus/defisit hasil usaha koperasi sesuai Permenkop UKM No. 2 Tahun 2024.",
          }
        : mode === "EQUITY_CHANGES"
          ? {
              breadcrumb: "Akuntansi / Laporan SAK EP / Perubahan Ekuitas",
              title: "Laporan Perubahan Ekuitas Koperasi (SAK EP)",
              subtitle:
                "Mutasi Simpanan Pokok, Simpanan Wajib, Modal Penyertaan, Dana Cadangan Pasal 41, dan SHU.",
            }
          : mode === "CASH_FLOW"
            ? {
                breadcrumb: "Akuntansi / Laporan SAK EP / Arus Kas",
                title: "Laporan Arus Kas Metode Langsung (SAK EP)",
                subtitle:
                  "Aliran kas masuk & keluar dari Aktivitas Operasi, Investasi, dan Pendanaan anggota.",
              }
            : {
                breadcrumb: "Akuntansi / Laporan SAK EP / Neraca",
                title: "Laporan Posisi Keuangan (Neraca SAK EP)",
                subtitle:
                  "Posisi Aset bersih (setelah CKPN) dibandingkan Kewajiban Simpanan Sukarela & Ekuitas Koperasi.",
              };

  const renderSignedCurrency = (amount: number) => {
    if (amount < 0) {
      return <span className="text-rose-600">({formatCurrency(Math.abs(amount))})</span>;
    }
    return <span>{formatCurrency(amount)}</span>;
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-brand-600">
            {headerMeta.breadcrumb}
          </p>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight">{headerMeta.title}</h2>
          <p className="text-sm text-slate-500">{headerMeta.subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {canManage && mode === "BALANCE_SHEET" && (
            <div className="flex items-center gap-2 bg-white px-3 py-1.5 rounded-xl border border-slate-200">
              <input
                type="month"
                value={periodMonth}
                onChange={(e) => setPeriodMonth(e.target.value)}
                className="text-xs font-semibold text-slate-800 focus:outline-none"
              />
              <button
                type="button"
                disabled={isPending}
                onClick={handleToggleLock}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold ${
                  isCurrentLocked
                    ? "bg-amber-50 text-amber-800 hover:bg-amber-100"
                    : "bg-sundawa-navy text-white hover:bg-sundawa-navy-light"
                }`}
              >
                {isCurrentLocked ? (
                  <>
                    <Unlock className="w-3.5 h-3.5" />
                    <span>Buka Kunci Periode</span>
                  </>
                ) : (
                  <>
                    <Lock className="w-3.5 h-3.5" />
                    <span>Tutup Buku Periode</span>
                  </>
                )}
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-brand-600 text-white text-sm font-semibold hover:bg-brand-700 shadow-sm"
          >
            <Download className="w-4 h-4" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {/* SAK EP 2025 Quick Navigation Switcher */}
      <div className="bg-white p-2 rounded-xl border border-slate-200 shadow-sm flex flex-wrap gap-1.5">
        {REPORT_TABS.map((tab) => (
          <Link
            key={tab.mode}
            href={tab.href}
            className={`px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-colors ${
              mode === tab.mode
                ? "bg-brand-600 text-white shadow-sm"
                : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            {tab.label}
          </Link>
        ))}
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

      {/* 1. NERACA SALDO (TRIAL BALANCE) */}
      {mode === "TRIAL_BALANCE" && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
            <span className="text-xs font-bold uppercase text-slate-600">
              Status Keseimbangan Neraca Saldo
            </span>
            {trialBalance.isBalanced ? (
              <Badge variant="success">Seimbang (Balanced)</Badge>
            ) : (
              <Badge variant="danger">Tidak Seimbang</Badge>
            )}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-500 uppercase">
                  <th className="py-3 px-4">Kode</th>
                  <th className="py-3 px-4">Nama Akun</th>
                  <th className="py-3 px-4 text-right">Awal (D)</th>
                  <th className="py-3 px-4 text-right">Awal (K)</th>
                  <th className="py-3 px-4 text-right">Mutasi (D)</th>
                  <th className="py-3 px-4 text-right">Mutasi (K)</th>
                  <th className="py-3 px-4 text-right">Akhir (D)</th>
                  <th className="py-3 px-4 text-right">Akhir (K)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {trialBalance.rows.map((r) => (
                  <tr key={r.code} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 font-mono text-xs font-semibold text-brand-700">
                      {r.code}
                    </td>
                    <td className="py-3 px-4 font-medium text-slate-900">{r.name}</td>
                    <td className="py-3 px-4 text-right text-slate-600">
                      {r.openingDebit > 0 ? formatCurrency(r.openingDebit) : "-"}
                    </td>
                    <td className="py-3 px-4 text-right text-slate-600">
                      {r.openingCredit > 0 ? formatCurrency(r.openingCredit) : "-"}
                    </td>
                    <td className="py-3 px-4 text-right text-slate-700">
                      {r.periodDebit > 0 ? formatCurrency(r.periodDebit) : "-"}
                    </td>
                    <td className="py-3 px-4 text-right text-slate-700">
                      {r.periodCredit > 0 ? formatCurrency(r.periodCredit) : "-"}
                    </td>
                    <td className="py-3 px-4 text-right font-semibold text-slate-900">
                      {r.endingDebit > 0 ? formatCurrency(r.endingDebit) : "-"}
                    </td>
                    <td className="py-3 px-4 text-right font-semibold text-slate-900">
                      {r.endingCredit > 0 ? formatCurrency(r.endingCredit) : "-"}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="bg-slate-100 border-t-2 border-slate-200 font-bold text-slate-900">
                  <td colSpan={2} className="py-3.5 px-4 text-right uppercase text-xs">
                    Total
                  </td>
                  <td className="py-3.5 px-4 text-right">
                    {formatCurrency(trialBalance.totalOpeningDebit)}
                  </td>
                  <td className="py-3.5 px-4 text-right">
                    {formatCurrency(trialBalance.totalOpeningCredit)}
                  </td>
                  <td className="py-3.5 px-4 text-right">
                    {formatCurrency(trialBalance.totalPeriodDebit)}
                  </td>
                  <td className="py-3.5 px-4 text-right">
                    {formatCurrency(trialBalance.totalPeriodCredit)}
                  </td>
                  <td className="py-3.5 px-4 text-right text-brand-700">
                    {formatCurrency(trialBalance.totalEndingDebit)}
                  </td>
                  <td className="py-3.5 px-4 text-right text-brand-700">
                    {formatCurrency(trialBalance.totalEndingCredit)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      )}

      {/* 2. LABA RUGI / PERHITUNGAN HASIL USAHA (PHU) */}
      {mode === "INCOME_STATEMENT" && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-white rounded-xl p-5 border border-slate-200 shadow-sm">
              <span className="text-xs font-semibold uppercase text-slate-500 block">
                Total Pendapatan KSP
              </span>
              <span className="text-2xl font-bold text-emerald-700 mt-1 block">
                {formatCurrency(incomeStatement.totalRevenue)}
              </span>
            </div>
            <div className="bg-white rounded-xl p-5 border border-slate-200 shadow-sm">
              <span className="text-xs font-semibold uppercase text-slate-500 block">
                Total Beban Simpanan, CKPN &amp; Operasional
              </span>
              <span className="text-2xl font-bold text-rose-600 mt-1 block">
                {formatCurrency(incomeStatement.totalExpense)}
              </span>
            </div>
            <div className="rounded-xl p-5 border border-brand-200 bg-brand-50/50 shadow-sm">
              <span className="text-xs font-semibold uppercase text-brand-700 block">
                Sisa Hasil Usaha (SHU) Bersih
              </span>
              <span className="text-2xl font-bold text-brand-700 mt-1 block">
                {formatCurrency(incomeStatement.netShu)}
              </span>
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden divide-y divide-slate-200">
            <div className="p-5 space-y-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-emerald-700">
                I. Partisipasi Bruto &amp; Pendapatan Operasional Simpan Pinjam
              </h3>
              <div className="divide-y divide-slate-100 text-sm">
                {incomeStatement.revenues.map((r) => (
                  <div key={r.code} className="py-2.5 flex items-center justify-between">
                    <span>
                      <span className="font-mono text-xs text-slate-500 mr-2">{r.code}</span>
                      <span className="font-medium text-slate-800">{r.name}</span>
                    </span>
                    <span className="font-semibold text-slate-900">
                      {formatCurrency(r.netBalance)}
                    </span>
                  </div>
                ))}
                <div className="pt-3 flex items-center justify-between font-bold text-emerald-700">
                  <span>Jumlah Pendapatan</span>
                  <span>{formatCurrency(incomeStatement.totalRevenue)}</span>
                </div>
              </div>
            </div>

            <div className="p-5 space-y-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-rose-700">
                II. Beban Pokok Simpanan, CKPN &amp; Operasional Koperasi
              </h3>
              <div className="divide-y divide-slate-100 text-sm">
                {incomeStatement.expenses.map((r) => (
                  <div key={r.code} className="py-2.5 flex items-center justify-between">
                    <span>
                      <span className="font-mono text-xs text-slate-500 mr-2">{r.code}</span>
                      <span className="font-medium text-slate-800">{r.name}</span>
                    </span>
                    <span className="font-semibold text-slate-900">
                      {formatCurrency(r.netBalance)}
                    </span>
                  </div>
                ))}
                <div className="pt-3 flex items-center justify-between font-bold text-rose-600">
                  <span>Jumlah Beban</span>
                  <span>{formatCurrency(incomeStatement.totalExpense)}</span>
                </div>
              </div>
            </div>

            <div className="px-5 py-4 bg-sundawa-navy text-white flex items-center justify-between font-bold text-base">
              <span>Sisa Hasil Usaha (SHU) Tahun Berjalan</span>
              <span>{formatCurrency(incomeStatement.netShu)}</span>
            </div>
          </div>
        </div>
      )}

      {/* 3. NERACA (BALANCE SHEET - SAK EP) */}
      {mode === "BALANCE_SHEET" && (
        <div className="space-y-4">
          <div className="bg-white px-5 py-3.5 rounded-xl border border-slate-200 shadow-sm flex items-center justify-between">
            <span className="text-xs font-bold uppercase text-slate-600">
              Verifikasi Persamaan Akuntansi SAK EP (Aset Bersih = Liabilitas + Ekuitas)
            </span>
            {balanceSheet.isBalanced ? (
              <Badge variant="success">Neraca Seimbang</Badge>
            ) : (
              <Badge variant="danger">Selisih Neraca</Badge>
            )}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Left: ASET */}
            <div className="bg-white rounded-xl border border-slate-200 shadow-sm flex flex-col justify-between overflow-hidden">
              <div className="p-5 space-y-3">
                <h3 className="text-xs font-bold uppercase tracking-wider text-brand-700 border-b border-slate-100 pb-2">
                  ASET (DISAJIKAN BERDASARKAN LIKUIDITAS)
                </h3>
                <div className="divide-y divide-slate-100 text-sm">
                  {balanceSheet.assets.map((r) => {
                    const val = signedBalanceSheetAmount(r);
                    return (
                      <div key={r.code} className="py-2.5 flex items-center justify-between">
                        <span>
                          <span className="font-mono text-xs text-slate-500 mr-2">{r.code}</span>
                          <span className="font-medium text-slate-800">{r.name}</span>
                        </span>
                        <span className="font-semibold text-slate-900 tabular-nums">
                          {renderSignedCurrency(val)}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
              <div className="px-5 py-4 bg-sundawa-navy text-white flex items-center justify-between font-bold text-sm">
                <span>TOTAL ASET BERSIH</span>
                <span>{formatCurrency(balanceSheet.totalAssets)}</span>
              </div>
            </div>

            {/* Right: KEWAJIBAN & EKUITAS */}
            <div className="bg-white rounded-xl border border-slate-200 shadow-sm flex flex-col justify-between overflow-hidden">
              <div className="p-5 space-y-5">
                <div className="space-y-2">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-amber-700 border-b border-slate-100 pb-2">
                    LIABILITAS (SIMPANAN SUKARELA, PAJAK &amp; KEWAJIBAN JANGKA PENDEK)
                  </h3>
                  <div className="divide-y divide-slate-100 text-sm">
                    {balanceSheet.liabilities.map((r) => (
                      <div key={r.code} className="py-2.5 flex items-center justify-between">
                        <span>
                          <span className="font-mono text-xs text-slate-500 mr-2">{r.code}</span>
                          <span className="font-medium text-slate-800">{r.name}</span>
                        </span>
                        <span className="font-semibold text-slate-900 tabular-nums">
                          {renderSignedCurrency(signedBalanceSheetAmount(r))}
                        </span>
                      </div>
                    ))}
                    <div className="pt-2.5 flex items-center justify-between font-bold text-slate-800">
                      <span>Subtotal Liabilitas</span>
                      <span>{formatCurrency(balanceSheet.totalLiabilities)}</span>
                    </div>
                  </div>
                </div>

                <div className="space-y-2">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-sundawa-bronze border-b border-slate-100 pb-2">
                    EKUITAS (SIMPANAN POKOK, WAJIB, CADANGAN &amp; SHU)
                  </h3>
                  <div className="divide-y divide-slate-100 text-sm">
                    {balanceSheet.equities.map((r) => (
                      <div key={r.code} className="py-2.5 flex items-center justify-between">
                        <span>
                          <span className="font-mono text-xs text-slate-500 mr-2">{r.code}</span>
                          <span className="font-medium text-slate-800">{r.name}</span>
                        </span>
                        <span className="font-semibold text-slate-900 tabular-nums">
                          {renderSignedCurrency(signedBalanceSheetAmount(r))}
                        </span>
                      </div>
                    ))}
                    <div className="py-2.5 flex items-center justify-between text-brand-700 font-semibold">
                      <span>SHU Tahun Berjalan (Otomatis dari PHU)</span>
                      <span>{formatCurrency(balanceSheet.currentYearShu)}</span>
                    </div>
                  </div>
                </div>
              </div>

              <div className="px-5 py-4 bg-sundawa-navy text-white flex items-center justify-between font-bold text-sm">
                <span>TOTAL LIABILITAS &amp; EKUITAS</span>
                <span>{formatCurrency(balanceSheet.totalLiabilitiesAndEquity)}</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 4. LAPORAN PERUBAHAN EKUITAS (SAK EP 2025) */}
      {mode === "EQUITY_CHANGES" && equityChanges && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
            <div className="bg-white rounded-xl p-4 border border-slate-200 shadow-sm">
              <span className="text-xs font-semibold uppercase text-slate-500 block">
                Ekuitas Awal
              </span>
              <span className="text-xl font-bold text-slate-900 mt-1 block tabular-nums">
                {formatCurrency(equityChanges.totalOpeningEquity)}
              </span>
            </div>
            <div className="bg-white rounded-xl p-4 border border-slate-200 shadow-sm">
              <span className="text-xs font-semibold uppercase text-emerald-700 block">
                Total Penambahan &amp; SHU
              </span>
              <span className="text-xl font-bold text-emerald-700 mt-1 block tabular-nums">
                +{formatCurrency(equityChanges.totalAdditions)}
              </span>
            </div>
            <div className="bg-white rounded-xl p-4 border border-slate-200 shadow-sm">
              <span className="text-xs font-semibold uppercase text-rose-600 block">
                Pengurangan / Settlement
              </span>
              <span className="text-xl font-bold text-rose-600 mt-1 block tabular-nums">
                -{formatCurrency(equityChanges.totalDeductions)}
              </span>
            </div>
            <div className="rounded-xl p-4 border border-brand-200 bg-brand-50/60 shadow-sm">
              <span className="text-xs font-semibold uppercase text-brand-700 block">
                Modal Sendiri Akhir (Acuan BMPP)
              </span>
              <span className="text-xl font-bold text-brand-700 mt-1 block tabular-nums">
                {formatCurrency(equityChanges.totalEndingEquity)}
              </span>
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-500 uppercase">
                    <th className="py-3.5 px-4">Kode</th>
                    <th className="py-3.5 px-4">Komponen Modal Koperasi</th>
                    <th className="py-3.5 px-4 text-right">Saldo Awal</th>
                    <th className="py-3.5 px-4 text-right">Penambahan Setoran / Cadangan</th>
                    <th className="py-3.5 px-4 text-right">Pengurangan / Anggota Keluar</th>
                    <th className="py-3.5 px-4 text-right">Saldo Akhir</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {equityChanges.rows.map((r) => (
                    <tr key={r.code} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4 font-mono text-xs font-semibold text-brand-700">
                        {r.code}
                      </td>
                      <td className="py-3 px-4 font-medium text-slate-900">{r.name}</td>
                      <td className="py-3 px-4 text-right tabular-nums text-slate-600">
                        {formatCurrency(r.openingBalance)}
                      </td>
                      <td className="py-3 px-4 text-right tabular-nums text-emerald-700 font-medium">
                        {r.additions > 0 ? `+${formatCurrency(r.additions)}` : "-"}
                      </td>
                      <td className="py-3 px-4 text-right tabular-nums text-rose-600 font-medium">
                        {r.deductions > 0 ? `-${formatCurrency(r.deductions)}` : "-"}
                      </td>
                      <td className="py-3 px-4 text-right tabular-nums font-bold text-slate-900">
                        {formatCurrency(r.endingBalance)}
                      </td>
                    </tr>
                  ))}
                  <tr className="bg-brand-50/40">
                    <td className="py-3 px-4 font-mono text-xs font-semibold text-brand-700">
                      SHU-PHU
                    </td>
                    <td className="py-3 px-4 font-semibold text-brand-800">
                      Sisa Hasil Usaha (SHU) Tahun Berjalan Belum Dibagikan
                    </td>
                    <td className="py-3 px-4 text-right text-slate-500">-</td>
                    <td className="py-3 px-4 text-right tabular-nums text-emerald-700 font-semibold">
                      {equityChanges.currentYearShu >= 0
                        ? `+${formatCurrency(equityChanges.currentYearShu)}`
                        : "-"}
                    </td>
                    <td className="py-3 px-4 text-right tabular-nums text-rose-600 font-semibold">
                      {equityChanges.currentYearShu < 0
                        ? `-${formatCurrency(Math.abs(equityChanges.currentYearShu))}`
                        : "-"}
                    </td>
                    <td className="py-3 px-4 text-right tabular-nums font-bold text-brand-700">
                      {formatCurrency(equityChanges.currentYearShu)}
                    </td>
                  </tr>
                </tbody>
                <tfoot>
                  <tr className="bg-sundawa-navy text-white font-bold">
                    <td colSpan={2} className="py-3.5 px-4 uppercase text-xs">
                      Total Ekuitas Koperasi (SAK EP)
                    </td>
                    <td className="py-3.5 px-4 text-right tabular-nums">
                      {formatCurrency(equityChanges.totalOpeningEquity)}
                    </td>
                    <td className="py-3.5 px-4 text-right tabular-nums">
                      {formatCurrency(equityChanges.totalAdditions)}
                    </td>
                    <td className="py-3.5 px-4 text-right tabular-nums">
                      {formatCurrency(equityChanges.totalDeductions)}
                    </td>
                    <td className="py-3.5 px-4 text-right tabular-nums">
                      {formatCurrency(equityChanges.totalEndingEquity)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* 5. LAPORAN ARUS KAS METODE LANGSUNG (SAK EP 2025) */}
      {mode === "CASH_FLOW" && cashFlow && (
        <div className="space-y-4">
          <div className="bg-white px-5 py-3.5 rounded-xl border border-slate-200 shadow-sm flex items-center justify-between">
            <span className="text-xs font-bold uppercase text-slate-600">
              Rekonsiliasi Kas Akhir Arus Kas terhadap Saldo Kas &amp; Bank Neraca
            </span>
            {cashFlow.isReconciled ? (
              <Badge variant="success">Terekonsiliasi Penuh dengan Neraca</Badge>
            ) : (
              <Badge variant="warning">Perlu Sinkronisasi Jurnal</Badge>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-white rounded-xl p-4 border border-slate-200 shadow-sm">
              <span className="text-xs font-semibold uppercase text-slate-500 block">
                Saldo Kas &amp; Bank Awal
              </span>
              <span className="text-xl font-bold text-slate-900 mt-1 block tabular-nums">
                {formatCurrency(cashFlow.openingCashBalance)}
              </span>
            </div>
            <div className="bg-white rounded-xl p-4 border border-slate-200 shadow-sm">
              <span className="text-xs font-semibold uppercase text-slate-500 block">
                Kenaikan / Penurunan Bersih Kas
              </span>
              <span
                className={`text-xl font-bold mt-1 block tabular-nums ${
                  cashFlow.netCashChange >= 0 ? "text-emerald-700" : "text-rose-600"
                }`}
              >
                {cashFlow.netCashChange >= 0 ? "+" : ""}
                {formatCurrency(cashFlow.netCashChange)}
              </span>
            </div>
            <div className="rounded-xl p-4 border border-brand-200 bg-brand-50/60 shadow-sm">
              <span className="text-xs font-semibold uppercase text-brand-700 block">
                Saldo Kas &amp; Bank Akhir (Likuiditas KSP)
              </span>
              <span className="text-xl font-bold text-brand-700 mt-1 block tabular-nums">
                {formatCurrency(cashFlow.endingCashBalance)}
              </span>
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden divide-y divide-slate-200">
            {[
              {
                title: "I. Arus Kas dari Aktivitas Operasi (Simpan Pinjam & Operasional)",
                items: cashFlow.operatingItems,
                subtotal: cashFlow.netOperatingCashFlow,
              },
              {
                title: "II. Arus Kas dari Aktivitas Investasi",
                items: cashFlow.investingItems,
                subtotal: cashFlow.netInvestingCashFlow,
              },
              {
                title: "III. Arus Kas dari Aktivitas Pendanaan (Simpanan Pokok, Wajib & SHU)",
                items: cashFlow.financingItems,
                subtotal: cashFlow.netFinancingCashFlow,
              },
            ].map((section) => (
              <div key={section.title} className="p-5 space-y-3">
                <h3 className="text-xs font-bold uppercase tracking-wider text-brand-700">
                  {section.title}
                </h3>
                {section.items.length === 0 ? (
                  <p className="text-xs text-slate-400 py-1">
                    Tidak ada mutasi kas pada kelompok aktivitas ini.
                  </p>
                ) : (
                  <div className="divide-y divide-slate-100 text-sm">
                    {section.items.map((item) => (
                      <div
                        key={item.accountCode}
                        className="py-2.5 flex flex-wrap items-center justify-between gap-2"
                      >
                        <div>
                          <span className="font-mono text-xs text-slate-500 mr-2">
                            {item.accountCode}
                          </span>
                          <span className="font-medium text-slate-800">{item.label}</span>
                          <span className="block text-[11px] text-slate-400">
                            Kas Masuk {formatCurrency(item.inflow)} · Kas Keluar{" "}
                            {formatCurrency(item.outflow)}
                          </span>
                        </div>
                        <span className="font-semibold tabular-nums">
                          {renderSignedCurrency(item.netCashFlow)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
                <div className="pt-2 border-t border-slate-100 flex items-center justify-between font-bold text-sm text-slate-900">
                  <span>Arus Kas Bersih Aktivitas</span>
                  <span className="tabular-nums">{renderSignedCurrency(section.subtotal)}</span>
                </div>
              </div>
            ))}

            <div className="px-5 py-4 bg-sundawa-navy text-white flex items-center justify-between font-bold text-sm">
              <span>SALDO KAS &amp; SETARA KAS AKHIR PERIODE</span>
              <span className="tabular-nums">{formatCurrency(cashFlow.endingCashBalance)}</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
