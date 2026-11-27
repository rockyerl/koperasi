"use client";

import React, { useDeferredValue, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Badge, Modal } from "@/shared";
import { formatCurrency, formatShortDate } from "@/lib/utils";
import type { MemberRow } from "@/features/master-data";
import type { PayrollBillingMemberRow, SavingsTransactionRow } from "../service";
import {
  confirmSavingsAction,
  createManualSavingsAction,
  generateMonthlyPayrollBillingAction,
} from "../actions";
import {
  Search,
  CheckCheck,
  CheckCircle2,
  AlertCircle,
  History,
  Calendar,
  Plus,
  FileSpreadsheet,
} from "lucide-react";

interface SavingsTableViewProps {
  breadcrumb: string;
  title: string;
  savingsLabel: string;
  showSukarelaSubTabs?: boolean;
  defaultSavingsType?: "POKOK" | "WAJIB" | "SUKARELA_PAYROLL" | "SUKARELA_TRANSFER";
  enablePayrollGenerator?: boolean;
  members?: MemberRow[];
  initialRows: SavingsTransactionRow[];
  canConfirm: boolean;
}

export function SavingsTableView({
  breadcrumb,
  title,
  savingsLabel,
  showSukarelaSubTabs = false,
  defaultSavingsType = "SUKARELA_TRANSFER",
  enablePayrollGenerator = false,
  members = [],
  initialRows,
  canConfirm,
}: SavingsTableViewProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [search, setSearch] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [sukarelaFilter, setSukarelaFilter] = useState<
    "ALL" | "SUKARELA_PAYROLL" | "SUKARELA_TRANSFER"
  >("ALL");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; message: string } | null>(
    null
  );

  // Modals
  const [confirmRow, setConfirmRow] = useState<SavingsTransactionRow | null>(null);
  const [isBulkConfirmOpen, setIsBulkConfirmOpen] = useState(false);
  const [isManualOpen, setIsManualOpen] = useState(false);
  const [isPayrollOpen, setIsPayrollOpen] = useState(false);
  const [billingMonth, setBillingMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const [historyMember, setHistoryMember] = useState<{
    memberId: string;
    memberName: string;
    nip: string;
  } | null>(null);

  const activeMembers = useMemo(() => members.filter((m) => m.status === "AKTIF"), [members]);

  const deferredSearch = useDeferredValue(search);

  const filtered = useMemo(() => {
    const q = deferredSearch.trim().toLowerCase();
    return initialRows.filter((row) => {
      const matchesSearch =
        !q || row.nip.toLowerCase().includes(q) || row.memberName.toLowerCase().includes(q);
      const matchesSub =
        !showSukarelaSubTabs || sukarelaFilter === "ALL" || row.type === sukarelaFilter;
      const matchesStart = !startDate || row.transactionDate >= startDate;
      const matchesEnd = !endDate || row.transactionDate <= endDate;
      return matchesSearch && matchesSub && matchesStart && matchesEnd;
    });
  }, [initialRows, deferredSearch, showSukarelaSubTabs, sukarelaFilter, startDate, endDate]);

  const rowsByMemberId = useMemo(() => {
    const map = new Map<string, SavingsTransactionRow[]>();
    for (const r of initialRows) {
      const arr = map.get(r.memberId) ?? [];
      arr.push(r);
      map.set(r.memberId, arr);
    }
    return map;
  }, [initialRows]);

  const selectedIdSet = useMemo(() => new Set(selectedIds), [selectedIds]);

  const pendingFilteredIds = useMemo(
    () => filtered.filter((r) => r.status === "PENDING").map((r) => r.id),
    [filtered]
  );

  const targetBulkIds = selectedIds.length > 0 ? selectedIds : pendingFilteredIds;

  const memberHistoryRows = useMemo(() => {
    if (!historyMember) return [];
    return rowsByMemberId.get(historyMember.memberId) ?? [];
  }, [historyMember, rowsByMemberId]);

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const downloadPayrollCsv = (period: string, rows: PayrollBillingMemberRow[]) => {
    const header = [
      "Periode",
      "NIP",
      "Nama Anggota",
      "Eselon",
      "Simpanan Wajib",
      "Simpanan Sukarela Payroll",
      "Cicilan Pinjaman",
      "Total Potong Gaji",
    ];
    const lines = rows.map((r) =>
      [
        period,
        r.nip,
        r.memberName,
        r.echelonName,
        String(r.mandatoryDeduction),
        String(r.voluntaryDeduction),
        String(r.installmentDue),
        String(r.totalPayrollDeduction),
      ]
        .map((v) => `"${String(v).replaceAll('"', '""')}"`)
        .join(",")
    );
    const csv = [header.join(","), ...lines].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `tagihan-potong-gaji-hrd-${period}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleConfirmSingle = () => {
    if (!confirmRow) return;
    startTransition(async () => {
      const res = await confirmSavingsAction([confirmRow.id]);
      setConfirmRow(null);
      if (res.success) {
        setFeedback({
          type: "success",
          message: res.message ?? "Pembayaran berhasil dikonfirmasi.",
        });
        router.refresh();
      } else {
        setFeedback({ type: "error", message: res.error ?? "Gagal mengonfirmasi pembayaran." });
      }
    });
  };

  const handleConfirmBulk = () => {
    if (targetBulkIds.length === 0) {
      setIsBulkConfirmOpen(false);
      return;
    }
    startTransition(async () => {
      const res = await confirmSavingsAction(targetBulkIds);
      setIsBulkConfirmOpen(false);
      setSelectedIds([]);
      if (res.success) {
        setFeedback({ type: "success", message: res.message ?? "Semua pembayaran dikonfirmasi." });
        router.refresh();
      } else {
        setFeedback({ type: "error", message: res.error ?? "Gagal konfirmasi massal." });
      }
    });
  };

  const handleManualDepositSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    startTransition(async () => {
      const res = await createManualSavingsAction(formData);
      if (res.success) {
        setIsManualOpen(false);
        setFeedback({
          type: "success",
          message: res.message ?? "Setoran loket berhasil disimpan.",
        });
        router.refresh();
      } else {
        setFeedback({ type: "error", message: res.error ?? "Gagal menyimpan setoran loket." });
      }
    });
  };

  const handleGeneratePayroll = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    startTransition(async () => {
      const res = await generateMonthlyPayrollBillingAction(billingMonth);
      if (res.success) {
        setIsPayrollOpen(false);
        if (res.payrollRows && res.payrollRows.length > 0) {
          downloadPayrollCsv(billingMonth, res.payrollRows);
        }
        setFeedback({
          type: "success",
          message: res.message ?? "Tagihan potong gaji HRD berhasil digenerate.",
        });
        router.refresh();
      } else {
        setFeedback({ type: "error", message: res.error ?? "Gagal membuat tagihan payroll." });
      }
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-brand-600">
            {breadcrumb}
          </p>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight">{title}</h2>
          <p className="text-sm text-slate-500">
            Verifikasi potongan gaji, setoran loket {savingsLabel.toLowerCase()}, dan rekonsiliasi
            HRD.
          </p>
        </div>

        {canConfirm && (
          <div className="flex flex-wrap items-center gap-2.5">
            {enablePayrollGenerator && (
              <button
                type="button"
                onClick={() => setIsPayrollOpen(true)}
                className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-white border border-slate-300 text-slate-700 text-sm font-semibold hover:bg-slate-50 transition-colors"
              >
                <FileSpreadsheet className="w-4 h-4 text-brand-600" />
                <span>Tagihan Payroll HRD</span>
              </button>
            )}
            {activeMembers.length > 0 && (
              <button
                type="button"
                onClick={() => setIsManualOpen(true)}
                className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-brand-50 border border-brand-200 text-brand-800 text-sm font-semibold hover:bg-brand-100 transition-colors"
              >
                <Plus className="w-4 h-4" />
                <span>Setoran Loket</span>
              </button>
            )}
            <button
              type="button"
              disabled={targetBulkIds.length === 0}
              onClick={() => setIsBulkConfirmOpen(true)}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-brand-600 text-white text-sm font-semibold hover:bg-brand-700 transition-colors shadow-sm disabled:opacity-50"
            >
              <CheckCheck className="w-4 h-4" />
              <span>Konfirmasi Semua ({targetBulkIds.length})</span>
            </button>
          </div>
        )}
      </div>

      {showSukarelaSubTabs && (
        <div className="bg-white p-2 rounded-xl border border-slate-200 shadow-sm inline-flex flex-wrap gap-1.5">
          {[
            { key: "ALL", label: "Semua Sukarela" },
            { key: "SUKARELA_PAYROLL", label: "Sukarela Payroll" },
            { key: "SUKARELA_TRANSFER", label: "Sukarela Transfer" },
          ].map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() =>
                setSukarelaFilter(tab.key as "ALL" | "SUKARELA_PAYROLL" | "SUKARELA_TRANSFER")
              }
              className={`px-3.5 py-2 rounded-lg text-sm font-semibold transition-colors ${
                sukarelaFilter === tab.key
                  ? "bg-brand-600 text-white shadow-sm"
                  : "text-slate-600 hover:bg-slate-100"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      )}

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

      {/* Filter Bar */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex flex-col lg:flex-row items-center gap-3">
        <div className="relative flex-1 w-full">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Cari NIP atau nama anggota..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-10 pr-4 py-2 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 text-slate-800"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto">
          <span className="text-xs font-semibold text-slate-500 flex items-center gap-1">
            <Calendar className="w-3.5 h-3.5" />
            Periode:
          </span>
          <input
            type="date"
            aria-label="Start Date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="py-2 px-3 rounded-lg border border-slate-200 text-sm text-slate-800 bg-white focus:ring-2 focus:ring-brand-500 focus:outline-none"
          />
          <span className="text-xs text-slate-400">s/d</span>
          <input
            type="date"
            aria-label="End Date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className="py-2 px-3 rounded-lg border border-slate-200 text-sm text-slate-800 bg-white focus:ring-2 focus:ring-brand-500 focus:outline-none"
          />
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-500 uppercase tracking-wider">
                {canConfirm && <th className="py-3.5 px-4 w-10"></th>}
                <th className="py-3.5 px-4">NIP</th>
                <th className="py-3.5 px-4">Nama</th>
                {showSukarelaSubTabs && <th className="py-3.5 px-4">Metode</th>}
                <th className="py-3.5 px-4">Jumlah Simpanan</th>
                <th className="py-3.5 px-4">Status</th>
                <th className="py-3.5 px-4">Tanggal</th>
                <th className="py-3.5 px-4 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-slate-400">
                    Tidak ada transaksi {savingsLabel.toLowerCase()} pada filter ini.
                  </td>
                </tr>
              ) : (
                filtered.map((row) => (
                  <tr key={row.id} className="hover:bg-slate-50/70 transition-colors">
                    {canConfirm && (
                      <td className="py-3.5 px-4">
                        <input
                          type="checkbox"
                          disabled={row.status !== "PENDING"}
                          checked={selectedIdSet.has(row.id)}
                          onChange={() => toggleSelect(row.id)}
                          className="w-4 h-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500 disabled:opacity-40"
                        />
                      </td>
                    )}
                    <td className="py-3.5 px-4 font-mono text-xs text-slate-700">{row.nip}</td>
                    <td className="py-3.5 px-4 font-semibold text-slate-900">{row.memberName}</td>
                    {showSukarelaSubTabs && (
                      <td className="py-3.5 px-4">
                        <Badge variant={row.type === "SUKARELA_PAYROLL" ? "gold" : "default"}>
                          {row.type === "SUKARELA_PAYROLL" ? "Payroll" : "Transfer"}
                        </Badge>
                      </td>
                    )}
                    <td className="py-3.5 px-4 font-semibold text-slate-900">
                      {row.direction === "PENARIKAN" ? "-" : ""}
                      {formatCurrency(row.amount)}
                    </td>
                    <td className="py-3.5 px-4">
                      {row.status === "CONFIRMED" ? (
                        <Badge variant="success">Terkonfirmasi</Badge>
                      ) : (
                        <Badge variant="warning">Menunggu Konfirmasi</Badge>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-slate-600">
                      {formatShortDate(row.transactionDate)}
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        {canConfirm && row.status === "PENDING" && (
                          <button
                            type="button"
                            onClick={() => setConfirmRow(row)}
                            className="px-3 py-1.5 rounded-lg bg-brand-600 text-white text-xs font-semibold hover:bg-brand-700 transition-colors"
                          >
                            Konfirmasi
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            setHistoryMember({
                              memberId: row.memberId,
                              memberName: row.memberName,
                              nip: row.nip,
                            })
                          }
                          title="Riwayat Simpanan"
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 text-xs font-semibold"
                        >
                          <History className="w-3.5 h-3.5" />
                          <span>Riwayat</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal: Input Setoran Loket Manual */}
      <Modal
        isOpen={isManualOpen}
        onClose={() => setIsManualOpen(false)}
        title="Input Setoran Simpanan Loket"
        description="Catat setoran tunai atau transfer langsung anggota melalui loket admin."
        maxWidth="md"
      >
        <form onSubmit={handleManualDepositSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Anggota Aktif (NIP / Nama) *
            </label>
            <select
              name="memberId"
              required
              defaultValue={activeMembers[0]?.id ?? ""}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white text-slate-900"
            >
              {activeMembers.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.nip} - {m.name}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Jenis Simpanan *
              </label>
              <select
                name="type"
                defaultValue={defaultSavingsType}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white text-slate-900"
              >
                <option value="POKOK">Simpanan Pokok (Ekuitas)</option>
                <option value="WAJIB">Simpanan Wajib (Ekuitas)</option>
                <option value="SUKARELA_TRANSFER">Simpanan Sukarela Transfer</option>
                <option value="SUKARELA_PAYROLL">Simpanan Sukarela Payroll</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Nominal Setoran (Rp) *
              </label>
              <input
                name="amount"
                type="number"
                min={10000}
                step={10000}
                required
                placeholder="250000"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm text-slate-900"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Tanggal Setor *
              </label>
              <input
                name="transactionDate"
                type="date"
                required
                defaultValue={new Date().toISOString().slice(0, 10)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm text-slate-900"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Catatan / No. Bukti
              </label>
              <input
                name="notes"
                placeholder="Setoran tunai loket / bukti transfer"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm text-slate-900"
              />
            </div>
          </div>

          <label className="flex items-center gap-2.5 p-3 rounded-lg bg-brand-50/70 border border-brand-200 text-xs font-medium text-slate-800 cursor-pointer">
            <input
              type="checkbox"
              name="autoConfirm"
              defaultChecked
              className="w-4 h-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
            />
            <span>Langsung konfirmasi lunas &amp; posting ke Jurnal Umum otomatis</span>
          </label>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setIsManualOpen(false)}
              className="px-4 py-2 rounded-lg border border-slate-200 text-sm font-medium text-slate-600"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={isPending}
              className="px-4 py-2 rounded-lg bg-brand-600 text-white text-sm font-semibold hover:bg-brand-700 disabled:opacity-60"
            >
              {isPending ? "Menyimpan..." : "Simpan Setoran"}
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal: Generate & Export Tagihan Potong Gaji HRD */}
      <Modal
        isOpen={isPayrollOpen}
        onClose={() => setIsPayrollOpen(false)}
        title="Generate & Export Tagihan Potong Gaji HRD"
        description="Buat tagihan bulanan Simpanan Wajib & Sukarela berdasarkan tarif Eselon secara idempotent dan unduh berkas CSV lengkap beserta cicilan jatuh tempo."
        maxWidth="md"
      >
        <form onSubmit={handleGeneratePayroll} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Periode Gaji (Bulan) *
            </label>
            <input
              type="month"
              required
              value={billingMonth}
              onChange={(e) => setBillingMonth(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm text-slate-900"
            />
          </div>

          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600 space-y-1">
            <p className="font-semibold text-slate-800">Alur Otomatis Siklus Gajian KSP:</p>
            <p>
              1. Sistem membuat baris tagihan Simpanan Wajib &amp; Sukarela Payroll anggota aktif
              yang belum tertagih pada periode ini.
            </p>
            <p>
              2. Sistem menggabungkannya dengan cicilan pinjaman jatuh tempo pada bulan yang sama
              lalu mengunduh CSV siap kirim ke HRD.
            </p>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setIsPayrollOpen(false)}
              className="px-4 py-2 rounded-lg border border-slate-200 text-sm font-medium text-slate-600"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={isPending}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-brand-600 text-white text-sm font-semibold hover:bg-brand-700 disabled:opacity-60"
            >
              <FileSpreadsheet className="w-4 h-4" />
              <span>{isPending ? "Memproses..." : "Generate & Unduh CSV HRD"}</span>
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal: Konfirmasi Satuan */}
      <Modal
        isOpen={Boolean(confirmRow)}
        onClose={() => setConfirmRow(null)}
        title={`Konfirmasi ${title}`}
        maxWidth="sm"
      >
        <div className="space-y-4">
          <p className="text-sm text-slate-600">
            Apakah Anda yakin ingin mengkonfirmasi bahwa{" "}
            <strong className="text-slate-900">{savingsLabel.toLowerCase()}</strong>{" "}
            <strong className="text-slate-900">{confirmRow?.memberName}</strong> sebesar{" "}
            <strong className="text-slate-900">{formatCurrency(confirmRow?.amount)}</strong> telah
            terpotong dari gaji / diterima?
          </p>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setConfirmRow(null)}
              className="px-4 py-2 rounded-lg border border-slate-200 text-sm font-medium text-slate-600 hover:bg-slate-50"
            >
              Batal
            </button>
            <button
              type="button"
              disabled={isPending}
              onClick={handleConfirmSingle}
              className="px-4 py-2 rounded-lg bg-brand-600 text-white text-sm font-semibold hover:bg-brand-700 disabled:opacity-60"
            >
              {isPending ? "Memproses..." : "Ya, Konfirmasi"}
            </button>
          </div>
        </div>
      </Modal>

      {/* Modal: Konfirmasi Semua Pembayaran */}
      <Modal
        isOpen={isBulkConfirmOpen}
        onClose={() => setIsBulkConfirmOpen(false)}
        title="Konfirmasi Semua Pembayaran"
        maxWidth="sm"
      >
        <div className="space-y-4">
          <p className="text-sm text-slate-600">
            Apakah Anda yakin ingin mengkonfirmasi semua{" "}
            <strong className="text-slate-900">{targetBulkIds.length} pembayaran</strong> sesuai
            filter yang dipilih?
          </p>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setIsBulkConfirmOpen(false)}
              className="px-4 py-2 rounded-lg border border-slate-200 text-sm font-medium text-slate-600 hover:bg-slate-50"
            >
              Batal
            </button>
            <button
              type="button"
              disabled={isPending}
              onClick={handleConfirmBulk}
              className="px-4 py-2 rounded-lg bg-brand-600 text-white text-sm font-semibold hover:bg-brand-700 disabled:opacity-60"
            >
              {isPending ? "Memproses..." : "Konfirmasi Semua"}
            </button>
          </div>
        </div>
      </Modal>

      {/* Modal: Riwayat Simpanan */}
      <Modal
        isOpen={Boolean(historyMember)}
        onClose={() => setHistoryMember(null)}
        title="Riwayat Simpanan"
        description={
          historyMember ? `${historyMember.memberName} · NIP ${historyMember.nip}` : undefined
        }
        maxWidth="lg"
      >
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-500 uppercase">
                <th className="py-2.5 px-3">Jenis Transaksi</th>
                <th className="py-2.5 px-3">Tanggal &amp; Waktu</th>
                <th className="py-2.5 px-3">Nominal</th>
                <th className="py-2.5 px-3">Saldo</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {memberHistoryRows.map((h) => (
                <tr key={h.id}>
                  <td className="py-3 px-3 font-medium text-slate-900">
                    {h.direction === "PENARIKAN" ? "Penarikan" : "Setoran"} ({h.type})
                  </td>
                  <td className="py-3 px-3 text-slate-600">{formatShortDate(h.transactionDate)}</td>
                  <td className="py-3 px-3 font-medium text-slate-800">
                    {formatCurrency(h.amount)}
                  </td>
                  <td className="py-3 px-3 font-semibold text-emerald-700">
                    {formatCurrency(h.balanceAfter)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Modal>
    </div>
  );
}
