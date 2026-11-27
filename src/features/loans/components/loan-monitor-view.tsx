"use client";

import React, { useDeferredValue, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Badge, Modal } from "@/shared";
import { formatCurrency, formatShortDate, isStoredObjectKey } from "@/lib/utils";
import type { MemberRow } from "@/features/master-data";
import type { LoanRow, InstallmentRow } from "../service";
import {
  calculateLoanSimulation,
  calculateMemberDsr,
  type LoanInterestMethod,
} from "../calculations";
import { createWalkInLoanAction } from "../actions";
import { Search, Calendar, Eye, Plus, CheckCircle2, AlertCircle } from "lucide-react";

interface LoanMonitorViewProps {
  loans: LoanRow[];
  installments: InstallmentRow[];
  members?: MemberRow[];
  canCreate?: boolean;
}

export function LoanMonitorView({
  loans,
  installments,
  members = [],
  canCreate = false,
}: LoanMonitorViewProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [search, setSearch] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [detailLoan, setDetailLoan] = useState<LoanRow | null>(null);
  const [isWalkInOpen, setIsWalkInOpen] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; message: string } | null>(
    null
  );

  // Live Walk-in Loan state
  const activeMembers = useMemo(() => members.filter((m) => m.status === "AKTIF"), [members]);
  const [selectedMemberId, setSelectedMemberId] = useState(activeMembers[0]?.id ?? "");
  const [walkInAmount, setWalkInAmount] = useState(12_000_000);
  const [walkInTenor, setWalkInTenor] = useState(12);
  const [walkInMethod, setWalkInMethod] = useState<LoanInterestMethod>("FLAT");
  const [walkInRate, setWalkInRate] = useState(10);

  const deferredSearch = useDeferredValue(search);

  const filtered = useMemo(() => {
    const q = deferredSearch.trim().toLowerCase();
    return loans.filter((l) => {
      const matchesSearch =
        !q ||
        l.nip.toLowerCase().includes(q) ||
        l.memberName.toLowerCase().includes(q) ||
        l.transactionCode.toLowerCase().includes(q);
      const matchesStart = !startDate || l.applicationDate >= startDate;
      const matchesEnd = !endDate || l.applicationDate <= endDate;
      return matchesSearch && matchesStart && matchesEnd;
    });
  }, [loans, deferredSearch, startDate, endDate]);

  // O(I) pre-index installments by loanId for O(1) modal lookup
  const installmentsByLoanId = useMemo(() => {
    const map = new Map<string, InstallmentRow[]>();
    for (const inst of installments) {
      const arr = map.get(inst.loanId) ?? [];
      arr.push(inst);
      map.set(inst.loanId, arr);
    }
    return map;
  }, [installments]);

  // O(L) pre-aggregate existing active monthly installments by memberId for O(1) DSR check
  const activeInstallmentByMemberId = useMemo(() => {
    const map = new Map<string, number>();
    for (const l of loans) {
      if (l.status === "ACTIVE" || l.status === "DISBURSED") {
        map.set(l.memberId, (map.get(l.memberId) ?? 0) + l.monthlyInstallment);
      }
    }
    return map;
  }, [loans]);

  const memberById = useMemo(() => new Map(activeMembers.map((m) => [m.id, m])), [activeMembers]);

  const selectedMember = memberById.get(selectedMemberId) ?? activeMembers[0] ?? null;

  const walkInSim = useMemo(
    () =>
      calculateLoanSimulation({
        principal: walkInAmount,
        tenorMonths: walkInTenor,
        annualInterestRate: walkInRate,
        interestMethod: walkInMethod,
      }),
    [walkInAmount, walkInTenor, walkInRate, walkInMethod]
  );

  const walkInDsr = useMemo(() => {
    if (!selectedMember) return null;
    return calculateMemberDsr({
      monthlySalary: selectedMember.monthlySalary,
      existingMonthlyInstallment: activeInstallmentByMemberId.get(selectedMember.id) ?? 0,
      newMonthlyInstallment: walkInSim.monthlyInstallment,
    });
  }, [selectedMember, activeInstallmentByMemberId, walkInSim.monthlyInstallment]);

  const detailInstallments = useMemo(() => {
    if (!detailLoan) return [];
    return installmentsByLoanId.get(detailLoan.id) ?? [];
  }, [detailLoan, installmentsByLoanId]);

  const handleWalkInSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    startTransition(async () => {
      const res = await createWalkInLoanAction(formData);
      if (res.success) {
        setIsWalkInOpen(false);
        setFeedback({ type: "success", message: res.message ?? "Pengajuan pinjaman disimpan." });
        router.refresh();
      } else {
        setFeedback({ type: "error", message: res.error ?? "Gagal membuat pengajuan pinjaman." });
      }
    });
  };

  const renderLoanStatus = (status: string) => {
    switch (status) {
      case "ACTIVE":
      case "DISBURSED":
        return <Badge variant="success">Aktif</Badge>;
      case "PAID_OFF":
        return <Badge variant="gold">Lunas</Badge>;
      case "APPROVED":
        return <Badge variant="default">Disetujui (Menunggu Cair)</Badge>;
      case "REJECTED":
        return <Badge variant="danger">Ditolak</Badge>;
      default:
        return <Badge variant="warning">Menunggu Approval</Badge>;
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-brand-600">
            Pinjaman / Monitor Pinjaman
          </p>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight">Monitor Pinjaman</h2>
          <p className="text-sm text-slate-500">
            Pantau seluruh pinjaman anggota, metode bunga (Flat/Efektif), sisa pokok aktual, dan
            jadwal angsuran penuh.
          </p>
        </div>

        {canCreate && activeMembers.length > 0 && (
          <button
            type="button"
            onClick={() => setIsWalkInOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-brand-600 text-white text-sm font-semibold hover:bg-brand-700 transition-colors shadow-sm"
          >
            <Plus className="w-4 h-4" />
            <span>Pengajuan Pinjaman Loket</span>
          </button>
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

      {/* Filter Bar */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex flex-col lg:flex-row items-center gap-3">
        <div className="relative flex-1 w-full">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Cari NIP, nama anggota, atau ID transaksi..."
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
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="py-2 px-3 rounded-lg border border-slate-200 text-sm text-slate-800 bg-white"
          />
          <span className="text-xs text-slate-400">s/d</span>
          <input
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className="py-2 px-3 rounded-lg border border-slate-200 text-sm text-slate-800 bg-white"
          />
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-500 uppercase tracking-wider">
                <th className="py-3.5 px-4">NIP</th>
                <th className="py-3.5 px-4">Nama</th>
                <th className="py-3.5 px-4">Total Pinjaman</th>
                <th className="py-3.5 px-4">Sisa Pokok</th>
                <th className="py-3.5 px-4">Tenor &amp; Bunga</th>
                <th className="py-3.5 px-4">Tanggal Pengajuan</th>
                <th className="py-3.5 px-4">Status</th>
                <th className="py-3.5 px-4 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-slate-400">
                    Tidak ada data pinjaman pada periode ini.
                  </td>
                </tr>
              ) : (
                filtered.map((loan) => (
                  <tr key={loan.id} className="hover:bg-slate-50/70">
                    <td className="py-3.5 px-4 font-mono text-xs text-slate-700">{loan.nip}</td>
                    <td className="py-3.5 px-4 font-semibold text-slate-900">{loan.memberName}</td>
                    <td className="py-3.5 px-4 font-semibold text-slate-900">
                      {formatCurrency(loan.approvedAmount)}
                    </td>
                    <td className="py-3.5 px-4 font-semibold text-brand-700">
                      {formatCurrency(loan.remainingPrincipal)}
                    </td>
                    <td className="py-3.5 px-4 text-slate-600">
                      {loan.tenorMonths} Bln ·{" "}
                      <span className="text-xs font-semibold text-slate-700">
                        {loan.interestMethod === "EFEKTIF" ? "Efektif" : "Flat"}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-slate-600">
                      {formatShortDate(loan.applicationDate)}
                    </td>
                    <td className="py-3.5 px-4">{renderLoanStatus(loan.status)}</td>
                    <td className="py-3.5 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => setDetailLoan(loan)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-brand-50 text-brand-700 hover:bg-brand-100 text-xs font-semibold"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>Lihat Detail</span>
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal: Pengajuan Pinjaman Loket (Walk-in) dengan Simulasi Flat/Efektif & DSR Gaji */}
      <Modal
        isOpen={isWalkInOpen}
        onClose={() => setIsWalkInOpen(false)}
        title="Pengajuan Pinjaman Loket (Walk-In)"
        description="Simulasi real-time bunga Flat / Efektif Anuitas dan pengecekan Debt Service Ratio (DSR) potong gaji."
        maxWidth="2xl"
      >
        <form onSubmit={handleWalkInSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Anggota Pemohon (NIP / Nama) *
            </label>
            <select
              name="memberId"
              required
              value={selectedMember?.id ?? ""}
              onChange={(e) => setSelectedMemberId(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white text-slate-900"
            >
              {activeMembers.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.nip} - {m.name} (Gaji: {formatCurrency(m.monthlySalary)})
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="col-span-2 sm:col-span-1">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Nominal Pinjaman (Rp) *
              </label>
              <input
                name="requestedAmount"
                type="number"
                min={500000}
                step={100000}
                required
                value={walkInAmount}
                onChange={(e) => setWalkInAmount(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm text-slate-900"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Tenor (Bulan) *
              </label>
              <input
                name="tenorMonths"
                type="number"
                min={1}
                max={120}
                required
                value={walkInTenor}
                onChange={(e) => setWalkInTenor(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm text-slate-900"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Metode Bunga *
              </label>
              <select
                name="interestMethod"
                value={walkInMethod}
                onChange={(e) => setWalkInMethod(e.target.value as LoanInterestMethod)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white text-slate-900"
              >
                <option value="FLAT">Flat Tetap</option>
                <option value="EFEKTIF">Efektif (Anuitas)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Bunga / Thn (Maks 24%) *
              </label>
              <input
                name="annualInterestRate"
                type="number"
                min={0}
                max={24}
                step={0.5}
                required
                value={walkInRate}
                onChange={(e) => setWalkInRate(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm text-slate-900"
              />
            </div>
          </div>

          {walkInDsr && (
            <div
              className={`p-3.5 rounded-xl border text-xs flex flex-wrap items-center justify-between gap-3 ${
                walkInDsr.isEligible
                  ? "bg-emerald-50/70 border-emerald-200 text-emerald-900"
                  : "bg-amber-50 border-amber-200 text-amber-900"
              }`}
            >
              <div>
                <p className="font-bold">
                  Evaluasi DSR Gaji: {walkInDsr.dsrPercent}% dari Gaji Bersih (Batas Aman{" "}
                  {walkInDsr.maxDsrPercent}%)
                </p>
                <p className="text-[11px] opacity-90">
                  Total Potongan Cicilan: {formatCurrency(walkInDsr.totalMonthlyInstallment)} / bln
                  · Plafon Cicilan Maksimal: {formatCurrency(walkInDsr.maxAllowedInstallment)} / bln
                </p>
              </div>
              <Badge variant={walkInDsr.isEligible ? "success" : "warning"}>
                {walkInDsr.isEligible ? "Layak DSR" : "Melebihi DSR 40%"}
              </Badge>
            </div>
          )}

          <div className="p-4 rounded-xl bg-brand-50/70 border border-brand-200/80 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div>
              <span className="text-slate-500 block">Cicilan / Bulan</span>
              <span className="font-bold text-brand-700 text-sm">
                {formatCurrency(walkInSim.monthlyInstallment)}
              </span>
            </div>
            <div>
              <span className="text-slate-500 block">Dana Diterima Bersih</span>
              <span className="font-bold text-emerald-700 text-sm">
                {formatCurrency(walkInSim.disbursedAmount)}
              </span>
            </div>
            <div>
              <span className="text-slate-500 block">Total Jasa Bunga</span>
              <span className="font-bold text-slate-900">
                {formatCurrency(walkInSim.totalInterest)}
              </span>
            </div>
            <div>
              <span className="text-slate-500 block">Total Jadwal Cicilan</span>
              <span className="font-bold text-slate-900">{walkInSim.schedule.length} Periode</span>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Keperluan / Catatan Loket
              </label>
              <input
                name="reviewNote"
                placeholder="Contoh: Pengajuan loket renovasi rumah / biaya pendidikan"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm text-slate-900"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Lampiran KTP / Slip Gaji (Opsional - Neon S3)
              </label>
              <input
                name="supportingDoc"
                type="file"
                accept=".pdf,.jpg,.jpeg,.png"
                className="w-full text-xs text-slate-600 file:mr-2.5 file:py-2 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-brand-50 file:text-brand-700 hover:file:bg-brand-100"
              />
            </div>
          </div>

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
              {isPending ? "Menyimpan..." : "Kirim ke Antrean Approval"}
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal: Detail Pembayaran */}
      <Modal
        isOpen={Boolean(detailLoan)}
        onClose={() => setDetailLoan(null)}
        title="Detail Pembayaran Pinjaman"
        description={
          detailLoan
            ? `${detailLoan.memberName} (${detailLoan.transactionCode}) · ${detailLoan.tenorMonths} Bulan · Metode ${detailLoan.interestMethod === "EFEKTIF" ? "Efektif Anuitas" : "Flat"}`
            : undefined
        }
        maxWidth="2xl"
      >
        {detailLoan && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs">
              <div>
                <span className="text-slate-500 block">Nominal Disetujui</span>
                <span className="font-bold text-slate-900 text-sm">
                  {formatCurrency(detailLoan.approvedAmount)}
                </span>
              </div>
              <div>
                <span className="text-slate-500 block">Cicilan / Bulan</span>
                <span className="font-bold text-slate-900 text-sm">
                  {formatCurrency(detailLoan.monthlyInstallment)}
                </span>
              </div>
              <div>
                <span className="text-slate-500 block">Sisa Pokok</span>
                <span className="font-bold text-brand-700 text-sm">
                  {formatCurrency(detailLoan.remainingPrincipal)}
                </span>
              </div>
              <div>
                <span className="text-slate-500 block">Bukti Transfer</span>
                {isStoredObjectKey(detailLoan.transferProofRef) ? (
                  <a
                    href={`/api/storage/presign?key=${encodeURIComponent(detailLoan.transferProofRef ?? "")}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-semibold text-brand-700 underline text-xs"
                  >
                    Buka Bukti S3 Privat
                  </a>
                ) : (
                  <span className="font-mono text-slate-700 text-xs">
                    {detailLoan.transferProofRef ?? "Belum diunggah"}
                  </span>
                )}
              </div>
            </div>

            <div className="overflow-x-auto max-h-96 border border-slate-200 rounded-lg">
              <table className="w-full text-left border-collapse text-sm">
                <thead className="sticky top-0 bg-slate-50">
                  <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500 uppercase">
                    <th className="py-2.5 px-3">Cicilan Ke</th>
                    <th className="py-2.5 px-3">Jatuh Tempo</th>
                    <th className="py-2.5 px-3">Pokok + Bunga</th>
                    <th className="py-2.5 px-3">Jumlah Pembayaran</th>
                    <th className="py-2.5 px-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {detailInstallments.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-8 text-center text-slate-400">
                        Belum ada jadwal cicilan tercatat (pinjaman belum dicairkan).
                      </td>
                    </tr>
                  ) : (
                    detailInstallments.map((inst) => (
                      <tr key={inst.id}>
                        <td className="py-2.5 px-3 font-semibold text-slate-900">
                          Cicilan ke-{inst.installmentNumber}
                        </td>
                        <td className="py-2.5 px-3 text-slate-600">
                          {formatShortDate(inst.dueDate)}
                        </td>
                        <td className="py-2.5 px-3 text-xs text-slate-500">
                          {formatCurrency(inst.principalAmount)} +{" "}
                          {formatCurrency(inst.interestAmount)}
                        </td>
                        <td className="py-2.5 px-3 font-semibold text-slate-900">
                          {formatCurrency(inst.totalAmount)}
                        </td>
                        <td className="py-2.5 px-3">
                          {inst.status === "CONFIRMED" ? (
                            <Badge variant="success">Sudah Dibayar</Badge>
                          ) : inst.status === "PENDING_CONFIRMATION" ? (
                            <Badge variant="warning">Menunggu Konfirmasi</Badge>
                          ) : (
                            <Badge variant="default">Belum Dibayar</Badge>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
