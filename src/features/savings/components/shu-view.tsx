"use client";

import React, { useDeferredValue, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Badge, Modal } from "@/shared";
import { formatCurrency } from "@/lib/utils";
import type { ShuRow } from "../service";
import type { MemberRow } from "@/features/master-data";
import {
  confirmShuAction,
  createShuDistributionAction,
  generateAutomatedShuAction,
} from "../actions";
import { Plus, Search, CheckCheck, CheckCircle2, AlertCircle, Calculator } from "lucide-react";

interface ShuViewProps {
  initialRows: ShuRow[];
  members: MemberRow[];
  canConfirm: boolean;
}

export function ShuView({ initialRows, members, canConfirm }: ShuViewProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [search, setSearch] = useState("");
  const [yearFilter, setYearFilter] = useState("ALL");
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [isAutoOpen, setIsAutoOpen] = useState(false);
  const [selectedMemberId, setSelectedMemberId] = useState(members[0]?.id ?? "");
  const [confirmRow, setConfirmRow] = useState<ShuRow | null>(null);
  const [isBulkOpen, setIsBulkOpen] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; message: string } | null>(
    null
  );

  const deferredSearch = useDeferredValue(search);

  const memberById = useMemo(() => new Map(members.map((m) => [m.id, m])), [members]);
  const selectedMember = memberById.get(selectedMemberId) ?? null;

  const years = useMemo(
    () =>
      Array.from(new Set(initialRows.map((r) => String(r.fiscalYear))))
        .sort()
        .reverse(),
    [initialRows]
  );

  const filtered = useMemo(() => {
    const q = deferredSearch.trim().toLowerCase();
    return initialRows.filter((row) => {
      const matchesSearch =
        !q ||
        row.nip.toLowerCase().includes(q) ||
        row.memberName.toLowerCase().includes(q) ||
        row.echelonName.toLowerCase().includes(q);
      const matchesYear = yearFilter === "ALL" || String(row.fiscalYear) === yearFilter;
      return matchesSearch && matchesYear;
    });
  }, [initialRows, deferredSearch, yearFilter]);

  const pendingIds = useMemo(
    () => filtered.filter((r) => r.status === "PENDING").map((r) => r.id),
    [filtered]
  );

  const handleAddSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    startTransition(async () => {
      const res = await createShuDistributionAction(formData);
      if (res.success) {
        setIsAddOpen(false);
        setFeedback({ type: "success", message: res.message ?? "SHU berhasil ditambahkan." });
        router.refresh();
      } else {
        setFeedback({ type: "error", message: res.error ?? "Gagal menambah SHU." });
      }
    });
  };

  const handleAutoGenerateSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    startTransition(async () => {
      const res = await generateAutomatedShuAction(formData);
      if (res.success) {
        setIsAutoOpen(false);
        setFeedback({
          type: "success",
          message: res.message ?? "Kalkulasi otomatis SHU RAT berhasil dijalankan.",
        });
        router.refresh();
      } else {
        setFeedback({ type: "error", message: res.error ?? "Gagal menghitung SHU otomatis." });
      }
    });
  };

  const handleConfirm = (ids: string[]) => {
    startTransition(async () => {
      const res = await confirmShuAction(ids);
      setConfirmRow(null);
      setIsBulkOpen(false);
      if (res.success) {
        setFeedback({ type: "success", message: res.message ?? "Pembayaran SHU dikonfirmasi." });
        router.refresh();
      } else {
        setFeedback({ type: "error", message: res.error ?? "Gagal konfirmasi SHU." });
      }
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-brand-600">
            Simpanan / Sisa Hasil Usaha
          </p>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight">
            Sisa Hasil Usaha (SHU)
          </h2>
          <p className="text-sm text-slate-500">
            Kalkulasi otomatis alokasi RAT (Jasa Modal &amp; Jasa Usaha) dari Laba Rugi (PHU) serta
            konfirmasi pembagian SHU.
          </p>
        </div>

        {canConfirm && (
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              disabled={pendingIds.length === 0}
              onClick={() => setIsBulkOpen(true)}
              className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-white border border-slate-300 text-slate-700 text-sm font-semibold hover:bg-slate-50 disabled:opacity-50"
            >
              <CheckCheck className="w-4 h-4 text-brand-600" />
              <span>Konfirmasi Semua ({pendingIds.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setIsAutoOpen(true)}
              className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-brand-50 border border-brand-200 text-brand-800 text-sm font-semibold hover:bg-brand-100"
            >
              <Calculator className="w-4 h-4" />
              <span>Hitung Otomatis SHU RAT</span>
            </button>
            <button
              type="button"
              onClick={() => setIsAddOpen(true)}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-brand-600 text-white text-sm font-semibold hover:bg-brand-700 shadow-sm"
            >
              <Plus className="w-4 h-4" />
              <span>Tambah Manual</span>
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

      {/* Search & Year Filter */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex flex-col sm:flex-row items-center gap-3">
        <div className="relative flex-1 w-full">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Cari NIP, nama anggota, atau eselon..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-10 pr-4 py-2 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 text-slate-800"
          />
        </div>
        <select
          value={yearFilter}
          onChange={(e) => setYearFilter(e.target.value)}
          className="w-full sm:w-44 py-2 px-3 rounded-lg border border-slate-200 text-sm bg-white text-slate-800"
        >
          <option value="ALL">Semua Tahun</option>
          {years.map((y) => (
            <option key={y} value={y}>
              Tahun {y}
            </option>
          ))}
        </select>
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-500 uppercase tracking-wider">
                <th className="py-3.5 px-4">NIP</th>
                <th className="py-3.5 px-4">Nama</th>
                <th className="py-3.5 px-4">Eselon</th>
                <th className="py-3.5 px-4">Total SHU</th>
                <th className="py-3.5 px-4">Tahun</th>
                <th className="py-3.5 px-4">Status</th>
                {canConfirm && <th className="py-3.5 px-4 text-right">Aksi</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filtered.map((row) => (
                <tr key={row.id} className="hover:bg-slate-50/70">
                  <td className="py-3.5 px-4 font-mono text-xs text-slate-700">{row.nip}</td>
                  <td className="py-3.5 px-4 font-semibold text-slate-900">{row.memberName}</td>
                  <td className="py-3.5 px-4 text-slate-600">{row.echelonName}</td>
                  <td className="py-3.5 px-4 font-semibold text-slate-900">
                    {formatCurrency(row.amount)}
                  </td>
                  <td className="py-3.5 px-4 text-slate-700 font-medium">{row.fiscalYear}</td>
                  <td className="py-3.5 px-4">
                    {row.status === "CONFIRMED" ? (
                      <Badge variant="success">Terkonfirmasi</Badge>
                    ) : (
                      <Badge variant="warning">Menunggu</Badge>
                    )}
                  </td>
                  {canConfirm && (
                    <td className="py-3.5 px-4 text-right">
                      {row.status === "PENDING" ? (
                        <button
                          type="button"
                          onClick={() => setConfirmRow(row)}
                          className="px-3 py-1.5 rounded-lg bg-brand-600 text-white text-xs font-semibold hover:bg-brand-700"
                        >
                          Konfirmasi
                        </button>
                      ) : (
                        <span className="text-xs text-slate-400">Selesai</span>
                      )}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal: Hitung Otomatis SHU RAT (UU Perkoperasian: Jasa Modal + Jasa Usaha) */}
      <Modal
        isOpen={isAutoOpen}
        onClose={() => setIsAutoOpen(false)}
        title="Kalkulator Otomatis SHU RAT"
        description="Hitung proporsi SHU per anggota secara proporsional dari SHU Bersih Laporan Laba Rugi (PHU) berdasarkan Modal Anggota (Simpanan Pokok + Wajib) dan Jasa Usaha (Bunga Pinjaman Terbayar)."
        maxWidth="md"
      >
        <form onSubmit={handleAutoGenerateSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Tahun Buku *
              </label>
              <input
                name="fiscalYear"
                type="number"
                min={2020}
                max={2100}
                required
                defaultValue={2026}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm text-slate-900"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Jasa Modal (%) *
              </label>
              <input
                name="jasaModalPercent"
                type="number"
                min={1}
                max={80}
                step={0.5}
                required
                defaultValue={25}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm text-slate-900"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Jasa Usaha (%) *
              </label>
              <input
                name="jasaUsahaPercent"
                type="number"
                min={1}
                max={80}
                step={0.5}
                required
                defaultValue={30}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm text-slate-900"
              />
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-brand-50/70 border border-brand-200 text-xs text-slate-700 space-y-1">
            <p className="font-semibold text-slate-900">Metode Alokasi Proporsional AD/ART:</p>
            <p>
              - <strong>Jasa Modal</strong> dibagi proporsional terhadap saldo Simpanan Pokok +
              Simpanan Wajib terkonfirmasi per anggota.
            </p>
            <p>
              - <strong>Jasa Usaha</strong> dibagi proporsional terhadap kontribusi bunga cicilan
              pinjaman yang telah dibayarkan anggota.
            </p>
            <p>
              - Sisa persentase otomatis dicadangkan untuk Dana Cadangan Koperasi, Pengurus,
              Pendidikan, dan Sosial.
            </p>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setIsAutoOpen(false)}
              className="px-4 py-2 rounded-lg border border-slate-200 text-sm font-medium text-slate-600"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={isPending}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-brand-600 text-white text-sm font-semibold hover:bg-brand-700 disabled:opacity-60"
            >
              <Calculator className="w-4 h-4" />
              <span>{isPending ? "Menghitung..." : "Hitung & Bagikan SHU"}</span>
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal Tambah SHU Manual */}
      <Modal
        isOpen={isAddOpen}
        onClose={() => setIsAddOpen(false)}
        title="Tambah Sisa Hasil Usaha Manual"
        maxWidth="md"
      >
        <form onSubmit={handleAddSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Anggota (NIP / Nama) *
            </label>
            <select
              name="memberId"
              required
              value={selectedMemberId}
              onChange={(e) => setSelectedMemberId(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white text-slate-900"
            >
              {members.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.nip} - {m.name}
                </option>
              ))}
            </select>
          </div>

          {selectedMember && (
            <div className="grid grid-cols-2 gap-3 p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs">
              <div>
                <span className="text-slate-500 block">Unit Bisnis</span>
                <span className="font-semibold text-slate-800">
                  {selectedMember.businessUnitName}
                </span>
              </div>
              <div>
                <span className="text-slate-500 block">Eselon</span>
                <span className="font-semibold text-slate-800">{selectedMember.echelonName}</span>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Total SHU (Rp) *
              </label>
              <input
                name="amount"
                type="number"
                min={1000}
                required
                placeholder="1500000"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm text-slate-900"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Tahun *</label>
              <input
                name="fiscalYear"
                type="number"
                min={2020}
                max={2100}
                required
                defaultValue={2026}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm text-slate-900"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setIsAddOpen(false)}
              className="px-4 py-2 rounded-lg border border-slate-200 text-sm font-medium text-slate-600"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={isPending}
              className="px-4 py-2 rounded-lg bg-brand-600 text-white text-sm font-semibold hover:bg-brand-700 disabled:opacity-60"
            >
              {isPending ? "Menyimpan..." : "Simpan"}
            </button>
          </div>
        </form>
      </Modal>

      {/* Confirm single / bulk */}
      <Modal
        isOpen={Boolean(confirmRow)}
        onClose={() => setConfirmRow(null)}
        title="Konfirmasi Pembayaran SHU"
        maxWidth="sm"
      >
        <div className="space-y-4">
          <p className="text-sm text-slate-600">
            Konfirmasi pembayaran SHU atas nama{" "}
            <strong className="text-slate-900">{confirmRow?.memberName}</strong> sebesar{" "}
            <strong className="text-slate-900">{formatCurrency(confirmRow?.amount)}</strong>?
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
        title="Konfirmasi Semua SHU"
        maxWidth="sm"
      >
        <div className="space-y-4">
          <p className="text-sm text-slate-600">
            Konfirmasi seluruh <strong>{pendingIds.length}</strong> pembayaran SHU sesuai filter?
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
              onClick={() => handleConfirm(pendingIds)}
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
