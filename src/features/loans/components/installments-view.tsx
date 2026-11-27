"use client";

import React, { useDeferredValue, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Badge, Modal } from "@/shared";
import { formatCurrency, formatShortDate } from "@/lib/utils";
import type { InstallmentRow } from "../service";
import { confirmInstallmentsAction, importInstallmentsAction } from "../actions";
import {
  Search,
  Calendar,
  CheckCheck,
  Upload,
  Download,
  CheckCircle2,
  AlertCircle,
} from "lucide-react";

interface InstallmentsViewProps {
  installments: InstallmentRow[];
  canConfirm: boolean;
}

export function InstallmentsView({ installments, canConfirm }: InstallmentsViewProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [methodTab, setMethodTab] = useState<"REGULAR" | "PAY_LATER">("REGULAR");
  const [search, setSearch] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [confirmTarget, setConfirmTarget] = useState<InstallmentRow | null>(null);
  const [isBulkOpen, setIsBulkOpen] = useState(false);
  const [isImportOpen, setIsImportOpen] = useState(false);
  const [importFileName, setImportFileName] = useState("");
  const [importCsvContent, setImportCsvContent] = useState("");
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; message: string } | null>(
    null
  );

  const deferredSearch = useDeferredValue(search);

  const filtered = useMemo(() => {
    const q = deferredSearch.trim().toLowerCase();
    return installments.filter((row) => {
      if (row.paymentMethod !== methodTab) return false;
      const matchesSearch =
        !q || row.nip.toLowerCase().includes(q) || row.memberName.toLowerCase().includes(q);
      const matchesStart = !startDate || row.dueDate >= startDate;
      const matchesEnd = !endDate || row.dueDate <= endDate;
      return matchesSearch && matchesStart && matchesEnd;
    });
  }, [installments, methodTab, deferredSearch, startDate, endDate]);

  const unconfirmedIds = useMemo(
    () => filtered.filter((r) => r.status !== "CONFIRMED").map((r) => r.id),
    [filtered]
  );

  const handleConfirm = (ids: string[]) => {
    startTransition(async () => {
      const res = await confirmInstallmentsAction(ids);
      setConfirmTarget(null);
      setIsBulkOpen(false);
      if (res.success) {
        setFeedback({
          type: "success",
          message: res.message ?? "Pembayaran berhasil dikonfirmasi.",
        });
        router.refresh();
      } else {
        setFeedback({ type: "error", message: res.error ?? "Gagal konfirmasi cicilan." });
      }
    });
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    setImportFileName(file?.name ?? "");
    if (file && file.name.toLowerCase().endsWith(".csv")) {
      const text = await file.text();
      setImportCsvContent(text);
    } else {
      setImportCsvContent("");
    }
  };

  const handleDownloadSampleCsv = () => {
    const unpaidByNip = new Map<string, { name: string; amount: number }>();
    for (const row of installments) {
      if (row.status !== "CONFIRMED" && !unpaidByNip.has(row.nip)) {
        unpaidByNip.set(row.nip, { name: row.memberName, amount: row.totalAmount });
      }
    }
    const header = "NIP,Nama Anggota,Cicilan Pinjaman";
    const lines = Array.from(unpaidByNip.entries()).map(
      ([nip, info]) => `"${nip}","${info.name}",${info.amount}`
    );
    const csv = [header, ...lines].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `template-realisasi-payroll-cicilan.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    if (!formData.get("fileName") && importFileName) {
      formData.set("fileName", importFileName);
    }
    startTransition(async () => {
      const res = await importInstallmentsAction(formData);
      if (res.success) {
        setIsImportOpen(false);
        setImportFileName("");
        setImportCsvContent("");
        setFeedback({ type: "success", message: res.message ?? "Import cicilan berhasil." });
        router.refresh();
      } else {
        setFeedback({ type: "error", message: res.error ?? "Gagal memproses file import." });
      }
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-brand-600">
            Pinjaman / Cicilan
          </p>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight">
            {methodTab === "REGULAR" ? "Pembayaran Cicilan" : "Pembayaran Cicilan: Pay Later"}
          </h2>
          <p className="text-sm text-slate-500">
            Verifikasi pembayaran cicilan potongan payroll, rekonsiliasi CSV HRD, atau metode Pay
            Later.
          </p>
        </div>

        {canConfirm && (
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => setIsImportOpen(true)}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white border border-slate-300 text-slate-700 text-sm font-semibold hover:bg-slate-50"
            >
              <Upload className="w-4 h-4 text-brand-600" />
              <span>Rekonsiliasi CSV HRD</span>
            </button>
            <button
              type="button"
              disabled={unconfirmedIds.length === 0}
              onClick={() => setIsBulkOpen(true)}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-brand-600 text-white text-sm font-semibold hover:bg-brand-700 shadow-sm disabled:opacity-50"
            >
              <CheckCheck className="w-4 h-4" />
              <span>Konfirmasi Semua ({unconfirmedIds.length})</span>
            </button>
          </div>
        )}
      </div>

      <div className="bg-white p-2 rounded-xl border border-slate-200 shadow-sm inline-flex gap-1.5">
        <button
          type="button"
          onClick={() => setMethodTab("REGULAR")}
          className={`px-4 py-2 rounded-lg text-sm font-semibold transition-colors ${
            methodTab === "REGULAR"
              ? "bg-brand-600 text-white shadow-sm"
              : "text-slate-600 hover:bg-slate-100"
          }`}
        >
          Cicilan Reguler / Payroll
        </button>
        <button
          type="button"
          onClick={() => setMethodTab("PAY_LATER")}
          className={`px-4 py-2 rounded-lg text-sm font-semibold transition-colors ${
            methodTab === "PAY_LATER"
              ? "bg-brand-600 text-white shadow-sm"
              : "text-slate-600 hover:bg-slate-100"
          }`}
        >
          Pay Later
        </button>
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

      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex flex-col lg:flex-row items-center gap-3">
        <div className="relative flex-1 w-full">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Cari NIP atau nama anggota..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-10 pr-4 py-2 rounded-lg border border-slate-200 text-sm text-slate-800"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto">
          <span className="text-xs font-semibold text-slate-500 flex items-center gap-1">
            <Calendar className="w-3.5 h-3.5" />
            Periode:
          </span>
          <input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="py-2 px-3 rounded-lg border border-slate-200 text-sm bg-white text-slate-800"
          />
          <span className="text-xs text-slate-400">s/d</span>
          <input
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className="py-2 px-3 rounded-lg border border-slate-200 text-sm bg-white text-slate-800"
          />
        </div>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-500 uppercase tracking-wider">
                <th className="py-3.5 px-4">NIP</th>
                <th className="py-3.5 px-4">Nama</th>
                <th className="py-3.5 px-4">Periode</th>
                <th className="py-3.5 px-4">Total Pinjaman</th>
                <th className="py-3.5 px-4">Cicilan</th>
                <th className="py-3.5 px-4">Jatuh Tempo</th>
                <th className="py-3.5 px-4">Status</th>
                {canConfirm && <th className="py-3.5 px-4 text-right">Aksi</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-slate-400">
                    Tidak ada data cicilan pada tab dan filter ini.
                  </td>
                </tr>
              ) : (
                filtered.map((row) => (
                  <tr key={row.id} className="hover:bg-slate-50/70">
                    <td className="py-3.5 px-4 font-mono text-xs text-slate-700">{row.nip}</td>
                    <td className="py-3.5 px-4 font-semibold text-slate-900">{row.memberName}</td>
                    <td className="py-3.5 px-4 text-slate-700">
                      Ke-{row.installmentNumber} / {row.tenorMonths}
                    </td>
                    <td className="py-3.5 px-4 text-slate-700">
                      {formatCurrency(row.loanTotalAmount)}
                    </td>
                    <td className="py-3.5 px-4 font-semibold text-slate-900">
                      {formatCurrency(row.totalAmount)}
                    </td>
                    <td className="py-3.5 px-4 text-slate-600">{formatShortDate(row.dueDate)}</td>
                    <td className="py-3.5 px-4">
                      {row.status === "CONFIRMED" ? (
                        <Badge variant="success">Sudah Dibayar</Badge>
                      ) : row.status === "PENDING_CONFIRMATION" ? (
                        <Badge variant="warning">Menunggu Konfirmasi</Badge>
                      ) : (
                        <Badge variant="default">Belum Dibayar</Badge>
                      )}
                    </td>
                    {canConfirm && (
                      <td className="py-3.5 px-4 text-right">
                        {row.status !== "CONFIRMED" ? (
                          <button
                            type="button"
                            onClick={() => setConfirmTarget(row)}
                            className="px-3 py-1.5 rounded-lg bg-brand-600 text-white text-xs font-semibold hover:bg-brand-700"
                          >
                            Konfirmasi
                          </button>
                        ) : (
                          <span className="text-xs text-slate-400">Terkonfirmasi</span>
                        )}
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal: Rekonsiliasi CSV Realisasi Potong Gaji HRD */}
      <Modal
        isOpen={isImportOpen}
        onClose={() => setIsImportOpen(false)}
        title="Rekonsiliasi CSV Potong Gaji Cicilan HRD"
        description="Unggah realisasi potong gaji HRD (.csv) untuk mencocokkan NIP & Nominal cicilan terbuka secara otomatis."
        maxWidth="md"
      >
        <form onSubmit={handleImportSubmit} className="space-y-4">
          <div className="flex items-center justify-between p-3 rounded-xl bg-brand-50/70 border border-brand-200 text-xs">
            <span className="text-slate-700 font-medium">
              Butuh format CSV realisasi HRD (NIP, Nama, Cicilan Pinjaman)?
            </span>
            <button
              type="button"
              onClick={handleDownloadSampleCsv}
              className="inline-flex items-center gap-1 font-bold text-brand-700 hover:underline shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Unduh Template</span>
            </button>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Tanggal Bayar Payroll *
            </label>
            <input
              name="paymentDate"
              type="date"
              required
              defaultValue={new Date().toISOString().slice(0, 10)}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm text-slate-900"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Berkas Realisasi HRD (.csv) *
            </label>
            <input
              type="file"
              accept=".csv,.xlsx,.xls"
              required
              onChange={handleFileChange}
              className="w-full text-sm text-slate-600 file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-brand-50 file:text-brand-700 hover:file:bg-brand-100"
            />
            <input type="hidden" name="fileName" value={importFileName} />
            <input type="hidden" name="csvContent" value={importCsvContent} />
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setIsImportOpen(false)}
              className="px-4 py-2 rounded-lg border border-slate-200 text-sm font-medium text-slate-600"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={isPending}
              className="px-4 py-2 rounded-lg bg-brand-600 text-white text-sm font-semibold hover:bg-brand-700 disabled:opacity-60"
            >
              {isPending ? "Merekonsiliasi..." : "Proses Rekonsiliasi"}
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        isOpen={Boolean(confirmTarget)}
        onClose={() => setConfirmTarget(null)}
        title="Konfirmasi Pembayaran Cicilan"
        maxWidth="sm"
      >
        <div className="space-y-4">
          <p className="text-sm text-slate-600">
            Konfirmasi cicilan ke-<strong>{confirmTarget?.installmentNumber}</strong> atas nama{" "}
            <strong className="text-slate-900">{confirmTarget?.memberName}</strong> sebesar{" "}
            <strong className="text-slate-900">{formatCurrency(confirmTarget?.totalAmount)}</strong>
            ?
          </p>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setConfirmTarget(null)}
              className="px-4 py-2 rounded-lg border border-slate-200 text-sm font-medium text-slate-600"
            >
              Batal
            </button>
            <button
              type="button"
              disabled={isPending}
              onClick={() => confirmTarget && handleConfirm([confirmTarget.id])}
              className="px-4 py-2 rounded-lg bg-brand-600 text-white text-sm font-semibold hover:bg-brand-700"
            >
              Konfirmasi
            </button>
          </div>
        </div>
      </Modal>

      <Modal
        isOpen={isBulkOpen}
        onClose={() => setIsBulkOpen(false)}
        title="Konfirmasi Semua Cicilan"
        maxWidth="sm"
      >
        <div className="space-y-4">
          <p className="text-sm text-slate-600">
            Apakah Anda yakin ingin mengkonfirmasi semuanya ({unconfirmedIds.length} cicilan)?
          </p>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setIsBulkOpen(false)}
              className="px-4 py-2 rounded-lg border border-slate-200 text-sm font-medium text-slate-600"
            >
              Batal
            </button>
            <button
              type="button"
              disabled={isPending}
              onClick={() => handleConfirm(unconfirmedIds)}
              className="px-4 py-2 rounded-lg bg-brand-600 text-white text-sm font-semibold hover:bg-brand-700"
            >
              Ya, Konfirmasi Semua
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
