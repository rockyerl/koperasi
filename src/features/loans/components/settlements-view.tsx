"use client";

import React, { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Badge, Modal } from "@/shared";
import { formatCurrency, formatShortDate } from "@/lib/utils";
import type { SettlementRow } from "../service";
import { confirmSettlementPaymentAction } from "../actions";
import { Search, Calendar, CheckCheck, CheckCircle2, AlertCircle } from "lucide-react";

interface SettlementsViewProps {
  settlements: SettlementRow[];
  canConfirm: boolean;
}

export function SettlementsView({ settlements, canConfirm }: SettlementsViewProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [typeTab, setTypeTab] = useState<"SETORAN" | "TOP_UP">("SETORAN");
  const [search, setSearch] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [confirmRow, setConfirmRow] = useState<SettlementRow | null>(null);
  const [isBulkOpen, setIsBulkOpen] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; message: string } | null>(
    null
  );

  const filtered = useMemo(() => {
    const q = search.toLowerCase();
    return settlements.filter((s) => {
      if (s.settlementType !== typeTab) return false;
      const matchesSearch =
        s.nip.toLowerCase().includes(q) || s.memberName.toLowerCase().includes(q);
      const matchesStart = !startDate || s.requestDate >= startDate;
      const matchesEnd = !endDate || s.requestDate <= endDate;
      return matchesSearch && matchesStart && matchesEnd;
    });
  }, [settlements, typeTab, search, startDate, endDate]);

  const confirmableIds = filtered
    .filter((s) => s.paymentStatus !== "CONFIRMED" && s.approvalStatus === "APPROVED")
    .map((s) => s.id);

  const handleConfirm = (ids: string[]) => {
    startTransition(async () => {
      const res = await confirmSettlementPaymentAction(ids);
      setConfirmRow(null);
      setIsBulkOpen(false);
      if (res.success) {
        setFeedback({
          type: "success",
          message: res.message ?? "Pembayaran berhasil dikonfirmasi.",
        });
        router.refresh();
      } else {
        setFeedback({ type: "error", message: res.error ?? "Gagal konfirmasi pelunasan." });
      }
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-brand-600">
            Pinjaman / Pelunasan
          </p>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight">
            {typeTab === "SETORAN" ? "Pelunasan Dipercepat Setoran" : "Pelunasan Dipercepat Top Up"}
          </h2>
          <p className="text-sm text-slate-500">
            Verifikasi pembayaran pelunasan dipercepat (via setoran langsung maupun top up
            pinjaman).
          </p>
        </div>

        {canConfirm && (
          <button
            type="button"
            disabled={confirmableIds.length === 0}
            onClick={() => setIsBulkOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-brand-600 text-white text-sm font-semibold hover:bg-brand-700 shadow-sm disabled:opacity-50"
          >
            <CheckCheck className="w-4 h-4" />
            <span>Konfirmasi Semua ({confirmableIds.length})</span>
          </button>
        )}
      </div>

      {/* Tabs Setoran / Top Up */}
      <div className="bg-white p-2 rounded-xl border border-slate-200 shadow-sm inline-flex gap-1.5">
        <button
          type="button"
          onClick={() => setTypeTab("SETORAN")}
          className={`px-4 py-2 rounded-lg text-sm font-semibold transition-colors ${
            typeTab === "SETORAN"
              ? "bg-brand-600 text-white shadow-sm"
              : "text-slate-600 hover:bg-slate-100"
          }`}
        >
          Pelunasan Dipercepat Setoran
        </button>
        <button
          type="button"
          onClick={() => setTypeTab("TOP_UP")}
          className={`px-4 py-2 rounded-lg text-sm font-semibold transition-colors ${
            typeTab === "TOP_UP"
              ? "bg-brand-600 text-white shadow-sm"
              : "text-slate-600 hover:bg-slate-100"
          }`}
        >
          Pelunasan Dipercepat Top Up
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

      {/* Search & Periode */}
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

      {/* Table (Figma columns: NIP, Nama, Cabang, Penalti, Range Periode, Total Pembayaran, Tanggal, Status) */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-500 uppercase tracking-wider">
                <th className="py-3.5 px-4">NIP</th>
                <th className="py-3.5 px-4">Nama</th>
                <th className="py-3.5 px-4">Penalti</th>
                <th className="py-3.5 px-4">Range Periode</th>
                <th className="py-3.5 px-4">Total Pembayaran</th>
                <th className="py-3.5 px-4">Tanggal</th>
                <th className="py-3.5 px-4">Status</th>
                {canConfirm && <th className="py-3.5 px-4 text-right">Aksi</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-slate-400">
                    Tidak ada data pelunasan pada kategori ini.
                  </td>
                </tr>
              ) : (
                filtered.map((row) => (
                  <tr key={row.id} className="hover:bg-slate-50/70">
                    <td className="py-3.5 px-4 font-mono text-xs text-slate-700">{row.nip}</td>
                    <td className="py-3.5 px-4 font-semibold text-slate-900">{row.memberName}</td>
                    <td className="py-3.5 px-4 text-rose-600 font-medium">
                      {formatCurrency(row.penaltyAmount)} ({row.penaltyRate}%)
                    </td>
                    <td className="py-3.5 px-4 text-slate-700">{row.periodRange}</td>
                    <td className="py-3.5 px-4 font-bold text-slate-900">
                      {formatCurrency(row.totalPayment)}
                    </td>
                    <td className="py-3.5 px-4 text-slate-600">
                      {formatShortDate(row.requestDate)}
                    </td>
                    <td className="py-3.5 px-4">
                      {row.paymentStatus === "CONFIRMED" ? (
                        <Badge variant="success">Terkonfirmasi</Badge>
                      ) : row.approvalStatus === "APPROVED" ? (
                        <Badge variant="gold">Approved · Menunggu Bayar</Badge>
                      ) : (
                        <Badge variant="warning">Menunggu Approval</Badge>
                      )}
                    </td>
                    {canConfirm && (
                      <td className="py-3.5 px-4 text-right">
                        {row.paymentStatus !== "CONFIRMED" && row.approvalStatus === "APPROVED" ? (
                          <button
                            type="button"
                            onClick={() => setConfirmRow(row)}
                            className="px-3 py-1.5 rounded-lg bg-brand-600 text-white text-xs font-semibold hover:bg-brand-700"
                          >
                            Konfirmasi
                          </button>
                        ) : (
                          <span className="text-xs text-slate-400">
                            {row.paymentStatus === "CONFIRMED" ? "Lunas" : "Perlu Approval"}
                          </span>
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

      {/* Modal Konfirmasi Pelunasan */}
      <Modal
        isOpen={Boolean(confirmRow)}
        onClose={() => setConfirmRow(null)}
        title="Konfirmasi Pembayaran Pelunasan"
        maxWidth="sm"
      >
        <div className="space-y-4">
          <p className="text-sm text-slate-600">
            Apakah Anda yakin ingin mengkonfirmasi pembayaran pelunasan{" "}
            <strong className="text-slate-900">{confirmRow?.memberName}</strong> sebesar{" "}
            <strong className="text-slate-900">{formatCurrency(confirmRow?.totalPayment)}</strong>?
          </p>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setConfirmRow(null)}
              className="px-4 py-2 rounded-lg border border-slate-200 text-sm font-medium text-slate-600"
            >
              Batal
            </button>
            <button
              type="button"
              disabled={isPending}
              onClick={() => confirmRow && handleConfirm([confirmRow.id])}
              className="px-4 py-2 rounded-lg bg-brand-600 text-white text-sm font-semibold hover:bg-brand-700"
            >
              Ya, Konfirmasi
            </button>
          </div>
        </div>
      </Modal>

      <Modal
        isOpen={isBulkOpen}
        onClose={() => setIsBulkOpen(false)}
        title="Konfirmasi Semua Pelunasan"
        maxWidth="sm"
      >
        <div className="space-y-4">
          <p className="text-sm text-slate-600">
            Konfirmasi seluruh <strong>{confirmableIds.length}</strong> pembayaran pelunasan yang
            telah disetujui?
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
              onClick={() => handleConfirm(confirmableIds)}
              className="px-4 py-2 rounded-lg bg-brand-600 text-white text-sm font-semibold hover:bg-brand-700"
            >
              Konfirmasi Semua
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
