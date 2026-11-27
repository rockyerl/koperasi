"use client";

import React, { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Badge, Modal } from "@/shared";
import { formatCurrency, formatShortDate } from "@/lib/utils";
import type { CashBankWithBalance, JournalEntryWithLines } from "../service";
import type { ChartOfAccount } from "@/db/schema";
import { recordQuickCashTransactionAction, upsertCashBankAccountAction } from "../actions";
import {
  ArrowDownLeft,
  ArrowUpRight,
  Plus,
  Landmark,
  CheckCircle2,
  AlertCircle,
} from "lucide-react";

interface CashBankViewProps {
  accounts: CashBankWithBalance[];
  coas: ChartOfAccount[];
  recentCashJournals: JournalEntryWithLines[];
  totalCashBankBalance: number;
  canManage: boolean;
}

export function CashBankView({
  accounts,
  coas,
  recentCashJournals,
  totalCashBankBalance,
  canManage,
}: CashBankViewProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [quickDirection, setQuickDirection] = useState<"CASH_OUT" | "CASH_IN" | null>(null);
  const [isAddBankOpen, setIsAddBankOpen] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; message: string } | null>(
    null
  );

  const assetCashCoas = useMemo(
    () => coas.filter((c) => c.accountType === "ASET" && c.code.startsWith("1110")),
    [coas]
  );

  const counterCoas = useMemo(() => {
    if (quickDirection === "CASH_OUT") {
      return coas.filter((c) => c.accountType === "BEBAN" || c.accountType === "ASET");
    }
    return coas.filter((c) => c.accountType === "PENDAPATAN" || c.accountType === "EKUITAS");
  }, [coas, quickDirection]);

  const handleQuickCashSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    startTransition(async () => {
      const res = await recordQuickCashTransactionAction(formData);
      if (res.success) {
        setQuickDirection(null);
        setFeedback({ type: "success", message: res.message ?? "Transaksi kas tercatat." });
        router.refresh();
      } else {
        setFeedback({ type: "error", message: res.error ?? "Gagal mencatat transaksi kas." });
      }
    });
  };

  const handleAddBankSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    startTransition(async () => {
      const res = await upsertCashBankAccountAction(formData);
      if (res.success) {
        setIsAddBankOpen(false);
        setFeedback({ type: "success", message: res.message ?? "Rekening disimpan." });
        router.refresh();
      } else {
        setFeedback({ type: "error", message: res.error ?? "Gagal menyimpan rekening." });
      }
    });
  };

  return (
    <div className="space-y-6">
      {/* Header + Quick Cashier Buttons */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-brand-600">Akuntansi / Kas &amp; Bank</p>
          <h1 className="text-xl font-bold text-sundawa-text tracking-tight">
            Kas &amp; Bank Operasional
          </h1>
          <p className="text-sm text-sundawa-muted">
            Pantau saldo Kas/Bank aktual dan catat biaya atau pendapatan harian tanpa perlu mengisi
            Debit-Kredit manual.
          </p>
        </div>

        {canManage && (
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => setQuickDirection("CASH_OUT")}
              className="min-h-11 inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-rose-600 text-white text-sm font-semibold hover:bg-rose-700 shadow-sm"
            >
              <ArrowUpRight className="w-4 h-4" aria-hidden="true" />
              <span>Catat Kas Keluar (Biaya)</span>
            </button>
            <button
              type="button"
              onClick={() => setQuickDirection("CASH_IN")}
              className="min-h-11 inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 shadow-sm"
            >
              <ArrowDownLeft className="w-4 h-4" aria-hidden="true" />
              <span>Catat Kas Masuk</span>
            </button>
            <button
              type="button"
              onClick={() => setIsAddBankOpen(true)}
              className="min-h-11 inline-flex items-center gap-2 px-3.5 py-2.5 rounded-lg border border-sundawa-border bg-white text-sundawa-text text-sm font-semibold hover:bg-sundawa-bg"
            >
              <Plus className="w-4 h-4 text-brand-600" aria-hidden="true" />
              <span>Tambah Rekening</span>
            </button>
          </div>
        )}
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

      {/* Total Balance Banner (Sundawa Navy) */}
      <div className="rounded-xl bg-sundawa-navy p-6 text-white shadow-sm border border-sundawa-navy-light flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <span className="text-xs font-semibold text-sundawa-gold block">
            Total Likuiditas Kas &amp; Bank Koperasi
          </span>
          <p className="text-3xl font-bold mt-1 tabular-nums">
            {formatCurrency(totalCashBankBalance)}
          </p>
          <p className="text-xs text-slate-300 mt-1">
            Terhitung dari saldo awal ditambah seluruh mutasi Simpanan, Pinjaman, Cicilan, dan Kas
            Operasional.
          </p>
        </div>
        <Badge variant="gold">{accounts.length} Akun Kas/Bank Terhubung</Badge>
      </div>

      {/* Bank Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {accounts.map((acc) => (
          <div
            key={acc.id}
            className="bg-white rounded-xl border border-sundawa-border shadow-sm p-5 space-y-3"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-lg bg-brand-50 text-brand-600 flex items-center justify-center">
                  <Landmark className="w-5 h-5" aria-hidden="true" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">{acc.name}</h3>
                  <p className="text-xs text-slate-500 font-mono">
                    {acc.bankName} · {acc.accountNumber}
                  </p>
                </div>
              </div>
              <Badge variant="default">COA {acc.coaCode}</Badge>
            </div>
            <div>
              <span className="text-[11px] uppercase font-semibold text-slate-400 block">
                Saldo Saat Ini
              </span>
              <span className="text-xl font-bold text-slate-900">
                {formatCurrency(acc.currentBalance)}
              </span>
            </div>
            <p className="text-xs text-slate-500 border-t border-slate-100 pt-2">{acc.purpose}</p>
          </div>
        ))}
      </div>

      {/* Recent Operational Cash In/Out */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              Riwayat Kas Masuk &amp; Kas Keluar Operasional
            </h3>
            <p className="text-xs text-slate-500">
              Transaksi operasional non-anggota (otomatis membentuk Jurnal Umum seimbang).
            </p>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-500 uppercase">
                <th className="py-3 px-4">No. Jurnal</th>
                <th className="py-3 px-4">Tanggal</th>
                <th className="py-3 px-4">Jenis</th>
                <th className="py-3 px-4">Keterangan</th>
                <th className="py-3 px-4 text-right">Nominal</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {recentCashJournals.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-slate-400">
                    Belum ada pencatatan kas operasional. Gunakan tombol{" "}
                    <strong>Catat Kas Keluar</strong> atau <strong>Catat Kas Masuk</strong> di atas.
                  </td>
                </tr>
              ) : (
                recentCashJournals.map((j) => (
                  <tr key={j.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 font-mono text-xs font-semibold text-brand-700">
                      {j.journalNumber}
                    </td>
                    <td className="py-3 px-4 text-slate-600">{formatShortDate(j.entryDate)}</td>
                    <td className="py-3 px-4">
                      {j.sourceType === "CASH_IN" ? (
                        <Badge variant="success">Kas Masuk</Badge>
                      ) : (
                        <Badge variant="danger">Kas Keluar</Badge>
                      )}
                    </td>
                    <td className="py-3 px-4 text-slate-800">{j.description}</td>
                    <td className="py-3 px-4 text-right font-bold text-slate-900">
                      {formatCurrency(j.totalDebit)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal: Mode Kasir Mudah (Quick Cash In / Cash Out) */}
      <Modal
        isOpen={Boolean(quickDirection)}
        onClose={() => setQuickDirection(null)}
        title={
          quickDirection === "CASH_OUT"
            ? "Catat Kas Keluar (Biaya / Pembelian)"
            : "Catat Kas Masuk (Pendapatan Lain)"
        }
        description="Pilih rekening dan kategori biaya atau pendapatan, jurnal Debit & Kredit disusun otomatis."
        maxWidth="md"
      >
        {quickDirection && (
          <form onSubmit={handleQuickCashSubmit} className="space-y-4">
            <input type="hidden" name="direction" value={quickDirection} />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Tanggal Transaksi *
                </label>
                <input
                  name="entryDate"
                  type="date"
                  required
                  defaultValue={new Date().toISOString().slice(0, 10)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm text-slate-900"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Nominal (Rp) *
                </label>
                <input
                  name="amount"
                  type="number"
                  min={1000}
                  required
                  placeholder="250000"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm text-slate-900"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {quickDirection === "CASH_OUT"
                  ? "Diambil dari Rekening Kas/Bank *"
                  : "Masuk ke Rekening Kas/Bank *"}
              </label>
              <select
                name="cashBankCoaCode"
                required
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white text-slate-900"
              >
                {accounts.map((a) => (
                  <option key={a.id} value={a.coaCode}>
                    {a.name} ({a.coaCode}) - Saldo {formatCurrency(a.currentBalance)}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {quickDirection === "CASH_OUT"
                  ? "Kategori Biaya / Pengeluaran *"
                  : "Kategori Pendapatan / Sumber Dana *"}
              </label>
              <select
                name="counterCoaCode"
                required
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white text-slate-900"
              >
                {counterCoas.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.code} - {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Keterangan *
              </label>
              <input
                name="description"
                required
                placeholder={
                  quickDirection === "CASH_OUT"
                    ? "Contoh: Pembayaran listrik & internet kantor bulan November"
                    : "Contoh: Pendapatan jasa giro bank"
                }
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm text-slate-900"
              />
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setQuickDirection(null)}
                className="px-4 py-2 rounded-lg border border-slate-200 text-sm font-medium text-slate-600"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={isPending}
                className="px-4 py-2 rounded-lg bg-brand-600 text-white text-sm font-semibold hover:bg-brand-700"
              >
                {isPending ? "Menyimpan..." : "Simpan & Jurnal Otomatis"}
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Modal: Tambah Rekening Kas/Bank */}
      <Modal
        isOpen={isAddBankOpen}
        onClose={() => setIsAddBankOpen(false)}
        title="Tambah Rekening Kas / Bank"
        maxWidth="md"
      >
        <form onSubmit={handleAddBankSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Nama Rekening *
            </label>
            <input
              name="name"
              required
              placeholder="Contoh: BNI Simpanan KSP"
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm text-slate-900"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Nama Bank *</label>
              <input
                name="bankName"
                required
                placeholder="BNI / Kas"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm text-slate-900"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                No. Rekening *
              </label>
              <input
                name="accountNumber"
                required
                placeholder="0891234567"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm text-slate-900"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Hubungkan ke Akun COA Kas/Bank *
            </label>
            <select
              name="coaCode"
              required
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white text-slate-900"
            >
              {assetCashCoas.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.code} - {c.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Keterangan</label>
            <input
              name="purpose"
              placeholder="Contoh: Penampung pembayaran cicilan"
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm text-slate-900"
            />
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setIsAddBankOpen(false)}
              className="px-4 py-2 rounded-lg border border-slate-200 text-sm font-medium text-slate-600"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={isPending}
              className="px-4 py-2 rounded-lg bg-brand-600 hover:bg-brand-700 text-white text-sm font-semibold"
            >
              Simpan
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
