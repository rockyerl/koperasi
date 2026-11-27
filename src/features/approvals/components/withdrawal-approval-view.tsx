"use client";

import React, { useDeferredValue, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Badge, Modal } from "@/shared";
import { formatCurrency, formatShortDate, isStoredObjectKey } from "@/lib/utils";
import type { MemberRow } from "@/features/master-data";
import type { WithdrawalRow } from "../service";
import {
  createWalkInWithdrawalAction,
  decideWithdrawalAction,
  uploadWithdrawalTransferProofAction,
} from "../actions";
import { Search, Upload, Download, CheckCircle2, AlertCircle, Plus, Lock } from "lucide-react";

interface WithdrawalApprovalViewProps {
  withdrawals: WithdrawalRow[];
  members?: MemberRow[];
}

export function WithdrawalApprovalView({ withdrawals, members = [] }: WithdrawalApprovalViewProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [activeTab, setActiveTab] = useState<"APPROVAL" | "EXPORT">("APPROVAL");
  const [search, setSearch] = useState("");
  const [bankFilter, setBankFilter] = useState("ALL");
  const [dateFilter, setDateFilter] = useState("");
  const [uploadTarget, setUploadTarget] = useState<WithdrawalRow | null>(null);
  const [proofFileName, setProofFileName] = useState("");
  const [isWalkInOpen, setIsWalkInOpen] = useState(false);
  const [selectedMemberId, setSelectedMemberId] = useState(members[0]?.id ?? "");
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; message: string } | null>(
    null
  );

  const deferredSearch = useDeferredValue(search);

  const memberById = useMemo(() => new Map(members.map((m) => [m.id, m])), [members]);
  const selectedMember = memberById.get(selectedMemberId) ?? members[0] ?? null;

  const banks = useMemo(
    () => Array.from(new Set(withdrawals.map((w) => w.bankName))).sort(),
    [withdrawals]
  );

  const filtered = useMemo(() => {
    const q = deferredSearch.trim().toLowerCase();
    return withdrawals.filter((w) => {
      const matchesSearch =
        !q ||
        w.nip.toLowerCase().includes(q) ||
        w.memberName.toLowerCase().includes(q) ||
        w.bankName.toLowerCase().includes(q);
      const matchesBank = bankFilter === "ALL" || w.bankName === bankFilter;
      const matchesDate = !dateFilter || w.requestDate === dateFilter;
      if (activeTab === "EXPORT") {
        return (w.status === "APPROVED" || w.status === "DISBURSED") && matchesBank && matchesDate;
      }
      return matchesSearch;
    });
  }, [withdrawals, activeTab, deferredSearch, bankFilter, dateFilter]);

  const exportTotalNominal = useMemo(
    () => filtered.reduce((acc, w) => acc + w.amount, 0),
    [filtered]
  );

  const handleDecision = (id: string, decision: "APPROVED" | "REJECTED") => {
    startTransition(async () => {
      const res = await decideWithdrawalAction(id, decision);
      if (res.success) {
        setFeedback({ type: "success", message: res.message ?? "Status penarikan diperbarui." });
        router.refresh();
      } else {
        setFeedback({ type: "error", message: res.error ?? "Gagal memproses penarikan." });
      }
    });
  };

  const handleWalkInSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    startTransition(async () => {
      const res = await createWalkInWithdrawalAction(formData);
      if (res.success) {
        setIsWalkInOpen(false);
        setFeedback({
          type: "success",
          message: res.message ?? "Pengajuan penarikan berhasil dibuat.",
        });
        router.refresh();
      } else {
        setFeedback({ type: "error", message: res.error ?? "Gagal membuat pengajuan penarikan." });
      }
    });
  };

  const handleUploadSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    if (!formData.get("transferProofRef") && proofFileName) {
      formData.set("transferProofRef", proofFileName);
    }
    startTransition(async () => {
      const res = await uploadWithdrawalTransferProofAction(formData);
      if (res.success) {
        setUploadTarget(null);
        setProofFileName("");
        setFeedback({
          type: "success",
          message: res.message ?? "Bukti transfer berhasil disimpan.",
        });
        router.refresh();
      } else {
        setFeedback({ type: "error", message: res.error ?? "Gagal mengunggah bukti transfer." });
      }
    });
  };

  const handleExportCsv = () => {
    const header = [
      "ID Batch",
      "Tanggal",
      "NIP",
      "Nama",
      "Jenis Simpanan",
      "Bank",
      "No Rekening",
      "Atas Nama",
      "Nominal",
      "Status",
    ];
    const lines = filtered.map((w) =>
      [
        w.batchCode ?? "GRP-DEFAULT",
        w.requestDate,
        w.nip,
        w.memberName,
        w.savingsType,
        w.bankName,
        w.bankAccountNumber,
        w.bankAccountHolder,
        String(w.amount),
        w.status,
      ]
        .map((v) => `"${String(v).replaceAll('"', '""')}"`)
        .join(",")
    );
    const csv = [header.join(","), ...lines].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `pencairan-simpanan-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    setFeedback({
      type: "success",
      message: `Berhasil mengekspor ${filtered.length} transaksi pencairan simpanan ke CSV.`,
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-brand-600">
            Approval / {activeTab === "APPROVAL" ? "Penarikan" : "Pencairan Simpanan / Export"}
          </p>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight">
            {activeTab === "APPROVAL" ? "Approval Penarikan Simpanan" : "Export Pencairan Simpanan"}
          </h2>
          <p className="text-sm text-slate-500">
            Setujui penarikan Simpanan Sukarela, kunci proteksi Pokok &amp; Wajib anggota aktif, dan
            ekspor batch pencairan bank.
          </p>
        </div>

        {members.length > 0 && (
          <button
            type="button"
            onClick={() => setIsWalkInOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-brand-600 text-white text-sm font-semibold hover:bg-brand-700 transition-colors shadow-sm"
          >
            <Plus className="w-4 h-4" />
            <span>Penarikan Loket</span>
          </button>
        )}
      </div>

      <div className="bg-white p-2 rounded-xl border border-slate-200 shadow-sm inline-flex gap-1.5">
        <button
          type="button"
          onClick={() => setActiveTab("APPROVAL")}
          className={`px-4 py-2 rounded-lg text-sm font-semibold transition-colors ${
            activeTab === "APPROVAL"
              ? "bg-brand-600 text-white shadow-sm"
              : "text-slate-600 hover:bg-slate-100"
          }`}
        >
          Approval Penarikan
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("EXPORT")}
          className={`px-4 py-2 rounded-lg text-sm font-semibold transition-colors ${
            activeTab === "EXPORT"
              ? "bg-brand-600 text-white shadow-sm"
              : "text-slate-600 hover:bg-slate-100"
          }`}
        >
          Pencairan Simpanan / Export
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

      {activeTab === "APPROVAL" ? (
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
          <div className="relative max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Cari NIP, nama anggota, atau bank..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-10 pr-4 py-2 rounded-lg border border-slate-200 text-sm text-slate-800"
            />
          </div>
        </div>
      ) : (
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <select
              value={bankFilter}
              onChange={(e) => setBankFilter(e.target.value)}
              className="py-2 px-3 rounded-lg border border-slate-200 text-sm bg-white text-slate-800"
            >
              <option value="ALL">Semua Bank</option>
              {banks.map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
            </select>
            <input
              type="date"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              className="py-2 px-3 rounded-lg border border-slate-200 text-sm bg-white text-slate-800"
            />
          </div>

          <div className="flex items-center gap-4">
            <div className="text-right">
              <span className="text-[11px] uppercase font-semibold text-slate-500 block">
                Total Nominal
              </span>
              <span className="text-base font-bold text-brand-700">
                {formatCurrency(exportTotalNominal)}
              </span>
            </div>
            <button
              type="button"
              disabled={filtered.length === 0}
              onClick={handleExportCsv}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-brand-600 text-white text-sm font-semibold hover:bg-brand-700 disabled:opacity-50"
            >
              <Download className="w-4 h-4" />
              <span>Export CSV</span>
            </button>
          </div>
        </div>
      )}

      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-500 uppercase tracking-wider">
                {activeTab === "EXPORT" && <th className="py-3.5 px-4">ID Batch</th>}
                <th className="py-3.5 px-4">NIP</th>
                <th className="py-3.5 px-4">Nama</th>
                <th className="py-3.5 px-4">Jenis</th>
                <th className="py-3.5 px-4">Rekening Tujuan</th>
                <th className="py-3.5 px-4">Nilai Nominal</th>
                <th className="py-3.5 px-4">Tanggal</th>
                <th className="py-3.5 px-4">Status</th>
                {activeTab === "APPROVAL" && <th className="py-3.5 px-4 text-right">Aksi</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filtered.map((w) => (
                <tr key={w.id} className="hover:bg-slate-50/70">
                  {activeTab === "EXPORT" && (
                    <td className="py-3.5 px-4 font-mono text-xs font-semibold text-brand-700">
                      {w.batchCode ?? "-"}
                    </td>
                  )}
                  <td className="py-3.5 px-4 font-mono text-xs text-slate-700">{w.nip}</td>
                  <td className="py-3.5 px-4 font-semibold text-slate-900">{w.memberName}</td>
                  <td className="py-3.5 px-4">
                    <Badge variant={w.savingsType === "SUKARELA" ? "default" : "gold"}>
                      {w.savingsType}
                    </Badge>
                  </td>
                  <td className="py-3.5 px-4 text-xs text-slate-700">
                    <span className="font-semibold">{w.bankName}</span> · {w.bankAccountNumber}
                    <span className="block text-slate-400">a.n. {w.bankAccountHolder}</span>
                  </td>
                  <td className="py-3.5 px-4 font-bold text-slate-900">
                    {formatCurrency(w.amount)}
                  </td>
                  <td className="py-3.5 px-4 text-slate-600">{formatShortDate(w.requestDate)}</td>
                  <td className="py-3.5 px-4">
                    {w.status === "DISBURSED" ? (
                      <Badge variant="success">Dicairkan</Badge>
                    ) : w.status === "APPROVED" ? (
                      <Badge variant="gold">Disetujui</Badge>
                    ) : w.status === "REJECTED" ? (
                      <Badge variant="danger">Ditolak</Badge>
                    ) : (
                      <Badge variant="warning">Menunggu</Badge>
                    )}
                  </td>
                  {activeTab === "APPROVAL" && (
                    <td className="py-3.5 px-4 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        {w.status === "PENDING" && (
                          <>
                            <button
                              type="button"
                              disabled={isPending}
                              onClick={() => handleDecision(w.id, "APPROVED")}
                              className="px-2.5 py-1.5 rounded-lg bg-brand-600 text-white text-xs font-semibold hover:bg-brand-700"
                            >
                              Approve
                            </button>
                            <button
                              type="button"
                              disabled={isPending}
                              onClick={() => handleDecision(w.id, "REJECTED")}
                              className="px-2.5 py-1.5 rounded-lg bg-rose-50 text-rose-700 text-xs font-semibold hover:bg-rose-100"
                            >
                              Tolak
                            </button>
                          </>
                        )}
                        {w.status === "APPROVED" && (
                          <button
                            type="button"
                            onClick={() => {
                              setUploadTarget(w);
                              setProofFileName("");
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700"
                          >
                            <Upload className="w-3.5 h-3.5" />
                            Upload Bukti
                          </button>
                        )}
                        {w.status === "DISBURSED" &&
                          (isStoredObjectKey(w.transferProofRef) ? (
                            <a
                              href={`/api/storage/presign?key=${encodeURIComponent(w.transferProofRef ?? "")}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-xs font-semibold text-brand-700 underline hover:text-brand-800"
                            >
                              Lihat Bukti S3
                            </a>
                          ) : (
                            <span className="text-xs font-mono text-slate-400">
                              {w.transferProofRef ?? "Selesai"}
                            </span>
                          ))}
                      </div>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal: Pengajuan Penarikan Loket (DEC-KSP-03 Guard) */}
      <Modal
        isOpen={isWalkInOpen}
        onClose={() => setIsWalkInOpen(false)}
        title="Pengajuan Penarikan Simpanan Loket"
        description="Sesuai kebijakan KSP (Permenkop 8/2023), anggota Aktif hanya dapat menarik Simpanan Sukarela."
        maxWidth="md"
      >
        <form onSubmit={handleWalkInSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Anggota (NIP / Nama) *
            </label>
            <select
              name="memberId"
              required
              value={selectedMember?.id ?? ""}
              onChange={(e) => setSelectedMemberId(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white text-slate-900"
            >
              {members.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.nip} - {m.name} ({m.status})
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
                name="savingsType"
                defaultValue="SUKARELA"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white text-slate-900"
              >
                <option value="SUKARELA">Simpanan Sukarela (Likuid)</option>
                <option value="WAJIB" disabled={selectedMember?.status === "AKTIF"}>
                  Simpanan Wajib {selectedMember?.status === "AKTIF" ? "(Terkunci - Aktif)" : ""}
                </option>
                <option value="POKOK" disabled={selectedMember?.status === "AKTIF"}>
                  Simpanan Pokok {selectedMember?.status === "AKTIF" ? "(Terkunci - Aktif)" : ""}
                </option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Nominal Penarikan (Rp) *
              </label>
              <input
                name="amount"
                type="number"
                min={10000}
                step={10000}
                required
                placeholder="500000"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm text-slate-900"
              />
            </div>
          </div>

          {selectedMember?.status === "AKTIF" && (
            <div className="p-3 rounded-xl bg-amber-50/80 border border-amber-200 text-xs text-amber-900 flex items-start gap-2">
              <Lock className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
              <span>
                Simpanan Pokok dan Wajib dikunci sebagai Modal Anggota (Ekuitas SAK EP) selama
                status <strong>Aktif</strong>. Untuk anggota resign/pensiun, gunakan tombol{" "}
                <strong>Settlement Keluar</strong> di menu Master Data Anggota.
              </span>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setIsWalkInOpen(false)}
              className="px-4 py-2 rounded-lg border border-slate-200 text-sm font-medium text-slate-600"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={isPending}
              className="px-4 py-2 rounded-lg bg-brand-600 text-white text-sm font-semibold hover:bg-brand-700 disabled:opacity-60"
            >
              {isPending ? "Memvalidasi Saldo..." : "Buat Pengajuan Penarikan"}
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        isOpen={Boolean(uploadTarget)}
        onClose={() => setUploadTarget(null)}
        title="Upload Bukti Transfer Penarikan"
        maxWidth="md"
      >
        {uploadTarget && (
          <form onSubmit={handleUploadSubmit} className="space-y-4">
            <input type="hidden" name="withdrawalId" value={uploadTarget.id} />
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-500">Rekening Tujuan</span>
                <span className="font-semibold text-slate-900">{uploadTarget.bankName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Atas Nama Penerima</span>
                <span className="font-semibold text-slate-900">
                  {uploadTarget.bankAccountHolder}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">No. Rekening</span>
                <span className="font-mono font-semibold text-slate-900">
                  {uploadTarget.bankAccountNumber}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Nilai Nominal</span>
                <span className="font-bold text-emerald-700">
                  {formatCurrency(uploadTarget.amount)}
                </span>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Upload Bukti Transfer (Tersimpan di Neon Object Storage) *
              </label>
              <input
                name="proofFile"
                type="file"
                accept=".pdf,.jpg,.jpeg,.png"
                required
                onChange={(e) => setProofFileName(e.target.files?.[0]?.name ?? "")}
                className="w-full text-sm text-slate-600 file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-brand-50 file:text-brand-700"
              />
              <input type="hidden" name="transferProofRef" value={proofFileName} />
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setUploadTarget(null)}
                className="px-4 py-2 rounded-lg border border-slate-200 text-sm font-medium text-slate-600"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={isPending}
                className="px-4 py-2 rounded-lg bg-brand-600 text-white text-sm font-semibold hover:bg-brand-700"
              >
                {isPending ? "Mengunggah..." : "Simpan Bukti Transfer"}
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
