"use client";

import React, { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Badge, Modal } from "@/shared";
import { formatCurrency } from "@/lib/utils";
import type { SettlementRow } from "@/features/loans";
import { calculateEarlySettlement } from "@/features/loans/calculations";
import {
  approveSettlementRequestAction,
  editSettlementTotalAction,
  reviseEarlySettlementAction,
} from "../actions";
import { Search, Edit3, SlidersHorizontal, CheckCircle2, AlertCircle } from "lucide-react";

interface SettlementApprovalViewProps {
  settlements: SettlementRow[];
}

export function SettlementApprovalView({ settlements }: SettlementApprovalViewProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [search, setSearch] = useState("");
  const [editTarget, setEditTarget] = useState<SettlementRow | null>(null);
  const [reviseTarget, setReviseTarget] = useState<SettlementRow | null>(null);
  const [reviseRemaining, setReviseRemaining] = useState(0);
  const [revisePenaltyRate, setRevisePenaltyRate] = useState(3);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; message: string } | null>(
    null
  );

  const filtered = useMemo(() => {
    const q = search.toLowerCase();
    return settlements.filter(
      (s) =>
        s.nip.toLowerCase().includes(q) ||
        s.memberName.toLowerCase().includes(q) ||
        s.bankName.toLowerCase().includes(q) ||
        s.bankAccountNumber.toLowerCase().includes(q)
    );
  }, [settlements, search]);

  const liveCalc = useMemo(
    () =>
      calculateEarlySettlement({
        remainingAmount: reviseRemaining,
        penaltyRate: revisePenaltyRate,
      }),
    [reviseRemaining, revisePenaltyRate]
  );

  const handleApprove = (id: string, decision: "APPROVED" | "REJECTED") => {
    startTransition(async () => {
      const res = await approveSettlementRequestAction(id, decision);
      if (res.success) {
        setFeedback({ type: "success", message: res.message ?? "Status pelunasan diperbarui." });
        router.refresh();
      } else {
        setFeedback({ type: "error", message: res.error ?? "Gagal memproses pelunasan." });
      }
    });
  };

  const handleEditTotal = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    startTransition(async () => {
      const res = await editSettlementTotalAction(formData);
      if (res.success) {
        setEditTarget(null);
        setFeedback({ type: "success", message: res.message ?? "Total pelunasan disunting." });
        router.refresh();
      } else {
        setFeedback({ type: "error", message: res.error ?? "Gagal menyunting total pelunasan." });
      }
    });
  };

  const handleReviseSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    startTransition(async () => {
      const res = await reviseEarlySettlementAction(formData);
      if (res.success) {
        setReviseTarget(null);
        setFeedback({ type: "success", message: res.message ?? "Revisi pelunasan disimpan." });
        router.refresh();
      } else {
        setFeedback({ type: "error", message: res.error ?? "Gagal merevisi pelunasan." });
      }
    });
  };

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-semibold uppercase tracking-wider text-brand-600">
          Approval / Pelunasan
        </p>
        <h2 className="text-xl font-bold text-slate-900 tracking-tight">Approval Pelunasan</h2>
        <p className="text-sm text-slate-500">
          Setujui pengajuan pelunasan dipercepat, sunting total pelunasan, atau revisi biaya penalti
          3%.
        </p>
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

      {/* Search */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
        <div className="relative max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Cari NIP, nama anggota, bank, atau nomor rekening..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-10 pr-4 py-2 rounded-lg border border-slate-200 text-sm text-slate-800"
          />
        </div>
      </div>

      {/* Table (Figma columns: NIP, Nama, No. Rekening, Nama Bank, Atas Nama, Total Pelunasan, Status) */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-500 uppercase tracking-wider">
                <th className="py-3.5 px-4">NIP</th>
                <th className="py-3.5 px-4">Nama</th>
                <th className="py-3.5 px-4">No. Rekening</th>
                <th className="py-3.5 px-4">Nama Bank</th>
                <th className="py-3.5 px-4">Atas Nama</th>
                <th className="py-3.5 px-4">Total Pelunasan</th>
                <th className="py-3.5 px-4">Status</th>
                <th className="py-3.5 px-4 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filtered.map((s) => (
                <tr key={s.id} className="hover:bg-slate-50/70">
                  <td className="py-3.5 px-4 font-mono text-xs text-slate-700">{s.nip}</td>
                  <td className="py-3.5 px-4 font-semibold text-slate-900">{s.memberName}</td>
                  <td className="py-3.5 px-4 font-mono text-xs text-slate-700">
                    {s.bankAccountNumber}
                  </td>
                  <td className="py-3.5 px-4 text-slate-700 font-medium">{s.bankName}</td>
                  <td className="py-3.5 px-4 text-slate-600">{s.bankAccountHolder}</td>
                  <td className="py-3.5 px-4 font-bold text-slate-900">
                    {formatCurrency(s.totalPayment)}
                    <span className="block text-[11px] font-normal text-slate-500">
                      Periode {s.periodRange} · Penalti {s.penaltyRate}%
                    </span>
                  </td>
                  <td className="py-3.5 px-4">
                    {s.approvalStatus === "APPROVED" ? (
                      <Badge variant="success">Approved</Badge>
                    ) : s.approvalStatus === "REJECTED" ? (
                      <Badge variant="danger">Ditolak</Badge>
                    ) : (
                      <Badge variant="warning">Menunggu</Badge>
                    )}
                  </td>
                  <td className="py-3.5 px-4 text-right">
                    <div className="inline-flex flex-wrap justify-end items-center gap-1.5">
                      {s.approvalStatus === "PENDING" && (
                        <>
                          <button
                            type="button"
                            disabled={isPending}
                            onClick={() => handleApprove(s.id, "APPROVED")}
                            className="px-2.5 py-1.5 rounded-lg bg-brand-600 text-white text-xs font-semibold hover:bg-brand-700"
                          >
                            Approve
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditTarget(s)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 text-slate-700 hover:bg-slate-200 text-xs font-semibold"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            Sunting
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setReviseTarget(s);
                              setReviseRemaining(s.remainingAmount);
                              setRevisePenaltyRate(s.penaltyRate);
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-50 text-amber-800 hover:bg-amber-100 text-xs font-semibold"
                          >
                            <SlidersHorizontal className="w-3.5 h-3.5" />
                            Revisi 3%
                          </button>
                        </>
                      )}
                      {s.approvalStatus !== "PENDING" && (
                        <span className="text-xs text-slate-400">Diproses</span>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal: Sunting Total Pelunasan (Figma fields: NIP, Nama, Total Pelunasan) */}
      <Modal
        isOpen={Boolean(editTarget)}
        onClose={() => setEditTarget(null)}
        title="Sunting Total Pelunasan"
        maxWidth="sm"
      >
        {editTarget && (
          <form onSubmit={handleEditTotal} className="space-y-4">
            <input type="hidden" name="settlementId" value={editTarget.id} />
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs space-y-1">
              <div className="flex justify-between">
                <span className="text-slate-500">NIP</span>
                <span className="font-mono font-semibold">{editTarget.nip}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Nama</span>
                <span className="font-semibold text-slate-900">{editTarget.memberName}</span>
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Total Pelunasan (Rp) *
              </label>
              <input
                name="totalPayment"
                type="number"
                min={1000}
                required
                defaultValue={editTarget.totalPayment}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm text-slate-900"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditTarget(null)}
                className="px-4 py-2 rounded-lg border border-slate-200 text-sm font-medium text-slate-600"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={isPending}
                className="px-4 py-2 rounded-lg bg-brand-600 text-white text-sm font-semibold hover:bg-brand-700"
              >
                Simpan
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Modal: Revisi Pelunasan Dipercepat (Figma: Jangka Periode, Sisa Pembayaran, Biaya Penalti 3%, Total Pembayaran) */}
      <Modal
        isOpen={Boolean(reviseTarget)}
        onClose={() => setReviseTarget(null)}
        title="Revisi Pelunasan Dipercepat"
        description={reviseTarget ? `${reviseTarget.memberName} (${reviseTarget.nip})` : undefined}
        maxWidth="md"
      >
        {reviseTarget && (
          <form onSubmit={handleReviseSubmit} className="space-y-4">
            <input type="hidden" name="settlementId" value={reviseTarget.id} />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Jangka Periode *
                </label>
                <input
                  name="periodRange"
                  required
                  defaultValue={reviseTarget.periodRange}
                  placeholder="Contoh: 3 - 5"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm text-slate-900"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Persentase Penalti (%) *
                </label>
                <input
                  name="penaltyRate"
                  type="number"
                  step="0.5"
                  min={0}
                  max={50}
                  required
                  value={revisePenaltyRate}
                  onChange={(e) => setRevisePenaltyRate(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm text-slate-900"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Sisa Pembayaran (Rp) *
              </label>
              <input
                name="remainingAmount"
                type="number"
                min={0}
                required
                value={reviseRemaining}
                onChange={(e) => setReviseRemaining(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm text-slate-900"
              />
            </div>

            {/* Live Calculation Summary */}
            <div className="p-4 rounded-xl bg-brand-50/70 border border-brand-200 space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-600">Sisa Pembayaran</span>
                <span className="font-semibold text-slate-900">
                  {formatCurrency(liveCalc.remainingAmount)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">Biaya Penalti ({liveCalc.penaltyRate}%)</span>
                <span className="font-semibold text-rose-600">
                  {formatCurrency(liveCalc.penaltyAmount)}
                </span>
              </div>
              <div className="flex justify-between pt-2 border-t border-brand-200 text-sm">
                <span className="font-bold text-slate-900">Total Pembayaran</span>
                <span className="font-bold text-brand-700">
                  {formatCurrency(liveCalc.totalPayment)}
                </span>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setReviseTarget(null)}
                className="px-4 py-2 rounded-lg border border-slate-200 text-sm font-medium text-slate-600"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={isPending}
                className="px-4 py-2 rounded-lg bg-brand-600 text-white text-sm font-semibold hover:bg-brand-700"
              >
                Simpan Revisi Total Pembayaran
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
