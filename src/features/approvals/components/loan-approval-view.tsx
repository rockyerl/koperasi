"use client";

import React, { useDeferredValue, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Badge, Modal } from "@/shared";
import { formatCurrency, formatShortDate, isStoredObjectKey } from "@/lib/utils";
import type { LoanRow } from "@/features/loans";
import {
  calculateLoanSimulation,
  calculateMemberDsr,
  evaluateBmppAndLiquidity,
  type LoanInterestMethod,
} from "@/features/loans/calculations";
import type { KspPrudentialMetrics } from "@/features/accounting/service";
import type { LoanDocument } from "@/db/schema";
import {
  decideLoanApprovalAction,
  reviseLoanAmountAction,
  uploadLoanTransferProofAction,
} from "../actions";
import {
  Search,
  Eye,
  SlidersHorizontal,
  Upload,
  CheckCircle2,
  AlertCircle,
  FileText,
} from "lucide-react";

interface LoanApprovalViewProps {
  loans: LoanRow[];
  documents: LoanDocument[];
  prudential?: KspPrudentialMetrics;
}

const DOC_LABELS: Record<string, string> = {
  BUKU_REKENING: "Buku Rekening",
  SLIP_GAJI: "Slip Gaji",
  KTP: "KTP",
  KK: "Kartu Keluarga (KK)",
  SURAT_PERNYATAAN_KUASA: "Surat Pernyataan & Kuasa",
};

export function LoanApprovalView({ loans, documents, prudential }: LoanApprovalViewProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [search, setSearch] = useState("");
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; message: string } | null>(
    null
  );

  // Active modals
  const [detailLoan, setDetailLoan] = useState<LoanRow | null>(null);
  const [reviseLoan, setReviseLoan] = useState<LoanRow | null>(null);
  const [revisedAmount, setRevisedAmount] = useState(0);
  const [revisedTenor, setRevisedTenor] = useState(12);
  const [revisedMethod, setRevisedMethod] = useState<LoanInterestMethod>("FLAT");
  const [uploadLoan, setUploadLoan] = useState<LoanRow | null>(null);
  const [proofFileName, setProofFileName] = useState("");

  const deferredSearch = useDeferredValue(search);

  const filtered = useMemo(() => {
    const q = deferredSearch.trim().toLowerCase();
    return loans.filter(
      (l) =>
        !q ||
        l.nip.toLowerCase().includes(q) ||
        l.memberName.toLowerCase().includes(q) ||
        l.transactionCode.toLowerCase().includes(q)
    );
  }, [loans, deferredSearch]);

  // O(D) single-pass Map index for O(1) modal document lookup
  const docsByLoanId = useMemo(() => {
    const map = new Map<string, LoanDocument[]>();
    for (const d of documents) {
      const arr = map.get(d.loanId) ?? [];
      arr.push(d);
      map.set(d.loanId, arr);
    }
    return map;
  }, [documents]);

  // O(L) single-pass Map index of active monthly installments & remaining principal per member for O(1) DSR + BMPP lookup
  const { activeInstallmentByMemberId, activePrincipalByMemberId } = useMemo(() => {
    const instMap = new Map<string, number>();
    const prinMap = new Map<string, number>();
    for (const l of loans) {
      if (l.status === "ACTIVE" || l.status === "DISBURSED") {
        instMap.set(l.memberId, (instMap.get(l.memberId) ?? 0) + l.monthlyInstallment);
        prinMap.set(l.memberId, (prinMap.get(l.memberId) ?? 0) + l.remainingPrincipal);
      }
    }
    return { activeInstallmentByMemberId: instMap, activePrincipalByMemberId: prinMap };
  }, [loans]);

  const detailBmpp = useMemo(() => {
    if (!detailLoan || !prudential) return null;
    const isAlreadyActive = detailLoan.status === "ACTIVE" || detailLoan.status === "DISBURSED";
    const existingPrin = activePrincipalByMemberId.get(detailLoan.memberId) ?? 0;
    return evaluateBmppAndLiquidity({
      isRelatedParty: detailLoan.memberIsRelatedParty,
      existingActivePrincipal: isAlreadyActive
        ? Math.max(0, existingPrin - detailLoan.remainingPrincipal)
        : existingPrin,
      newLoanPrincipal: detailLoan.approvedAmount,
      totalOwnEquity: prudential.totalOwnEquity,
      liquidCashAndBank: prudential.liquidCashAndBank,
      shortTermSavingsLiability: prudential.shortTermSavingsLiability,
    });
  }, [detailLoan, prudential, activePrincipalByMemberId]);

  const detailDocs = useMemo(() => {
    if (!detailLoan) return [];
    return docsByLoanId.get(detailLoan.id) ?? [];
  }, [detailLoan, docsByLoanId]);

  const detailDsr = useMemo(() => {
    if (!detailLoan) return null;
    const isAlreadyActive = detailLoan.status === "ACTIVE" || detailLoan.status === "DISBURSED";
    const existing = activeInstallmentByMemberId.get(detailLoan.memberId) ?? 0;
    return calculateMemberDsr({
      monthlySalary: detailLoan.memberMonthlySalary,
      existingMonthlyInstallment: isAlreadyActive
        ? Math.max(0, existing - detailLoan.monthlyInstallment)
        : existing,
      newMonthlyInstallment: detailLoan.monthlyInstallment,
    });
  }, [detailLoan, activeInstallmentByMemberId]);

  const liveSimulation = useMemo(() => {
    if (!reviseLoan) return null;
    return calculateLoanSimulation({
      principal: revisedAmount,
      tenorMonths: revisedTenor,
      annualInterestRate: reviseLoan.annualInterestRate,
      interestMethod: revisedMethod,
    });
  }, [reviseLoan, revisedAmount, revisedTenor, revisedMethod]);

  const reviseDsr = useMemo(() => {
    if (!reviseLoan || !liveSimulation) return null;
    return calculateMemberDsr({
      monthlySalary: reviseLoan.memberMonthlySalary,
      existingMonthlyInstallment: activeInstallmentByMemberId.get(reviseLoan.memberId) ?? 0,
      newMonthlyInstallment: liveSimulation.monthlyInstallment,
    });
  }, [reviseLoan, liveSimulation, activeInstallmentByMemberId]);

  const openReviseModal = (loan: LoanRow) => {
    setDetailLoan(null);
    setReviseLoan(loan);
    setRevisedAmount(loan.approvedAmount);
    setRevisedTenor(loan.tenorMonths);
    setRevisedMethod(loan.interestMethod === "EFEKTIF" ? "EFEKTIF" : "FLAT");
  };

  const handleDecision = (loanId: string, decision: "APPROVED" | "REJECTED") => {
    startTransition(async () => {
      const res = await decideLoanApprovalAction(loanId, decision);
      setDetailLoan(null);
      if (res.success) {
        setFeedback({ type: "success", message: res.message ?? "Status approval diperbarui." });
        router.refresh();
      } else {
        setFeedback({ type: "error", message: res.error ?? "Gagal memproses approval." });
      }
    });
  };

  const handleReviseSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    startTransition(async () => {
      const res = await reviseLoanAmountAction(formData);
      if (res.success) {
        setReviseLoan(null);
        setFeedback({ type: "success", message: res.message ?? "Revisi nominal berhasil." });
        router.refresh();
      } else {
        setFeedback({ type: "error", message: res.error ?? "Gagal menyimpan revisi nominal." });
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
      const res = await uploadLoanTransferProofAction(formData);
      if (res.success) {
        setUploadLoan(null);
        setProofFileName("");
        setFeedback({
          type: "success",
          message: res.message ?? "Bukti transfer berhasil diunggah.",
        });
        router.refresh();
      } else {
        setFeedback({ type: "error", message: res.error ?? "Gagal mengunggah bukti transfer." });
      }
    });
  };

  const renderStatus = (status: string) => {
    switch (status) {
      case "PENDING_APPROVAL":
        return <Badge variant="warning">Menunggu Approval</Badge>;
      case "APPROVED":
        return <Badge variant="gold">Disetujui · Upload Bukti</Badge>;
      case "ACTIVE":
      case "DISBURSED":
        return <Badge variant="success">Dicairkan / Aktif</Badge>;
      case "PAID_OFF":
        return <Badge variant="default">Lunas</Badge>;
      case "REJECTED":
        return <Badge variant="danger">Ditolak</Badge>;
      default:
        return <Badge variant="outline">{status}</Badge>;
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-semibold uppercase tracking-wider text-brand-600">
          Approval / Pinjaman
        </p>
        <h2 className="text-xl font-bold text-slate-900 tracking-tight">Approval Pinjaman</h2>
        <p className="text-sm text-slate-500">
          Verifikasi rincian &amp; dokumen pinjaman, evaluasi DSR gaji (batas 40%), revisi simulasi
          Flat/Efektif, dan pencairan penuh.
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
            placeholder="Cari NIP, nama anggota, atau ID transaksi..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-10 pr-4 py-2 rounded-lg border border-slate-200 text-sm text-slate-800"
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
                <th className="py-3.5 px-4">Permintaan Pinjaman</th>
                <th className="py-3.5 px-4">Tenor &amp; Metode</th>
                <th className="py-3.5 px-4">Status</th>
                <th className="py-3.5 px-4 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filtered.map((loan) => (
                <tr key={loan.id} className="hover:bg-slate-50/70">
                  <td className="py-3.5 px-4 font-mono text-xs text-slate-700">{loan.nip}</td>
                  <td className="py-3.5 px-4 font-semibold text-slate-900">{loan.memberName}</td>
                  <td className="py-3.5 px-4 font-semibold text-slate-900">
                    {formatCurrency(loan.approvedAmount)}
                    {loan.approvedAmount !== loan.requestedAmount && (
                      <span className="block text-[11px] text-slate-400 line-through font-normal">
                        {formatCurrency(loan.requestedAmount)}
                      </span>
                    )}
                  </td>
                  <td className="py-3.5 px-4 text-slate-600">
                    {loan.tenorMonths} Bulan ·{" "}
                    <span className="text-xs font-semibold text-slate-700">
                      {loan.interestMethod === "EFEKTIF" ? "Efektif" : "Flat"}
                    </span>
                  </td>
                  <td className="py-3.5 px-4">{renderStatus(loan.status)}</td>
                  <td className="py-3.5 px-4 text-right">
                    <div className="inline-flex flex-wrap justify-end items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setDetailLoan(loan)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 text-slate-700 hover:bg-slate-200 text-xs font-semibold"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        Rincian
                      </button>
                      {loan.status === "PENDING_APPROVAL" && (
                        <button
                          type="button"
                          onClick={() => openReviseModal(loan)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-50 text-amber-700 hover:bg-amber-100 text-xs font-semibold"
                        >
                          <SlidersHorizontal className="w-3.5 h-3.5" />
                          Revisi
                        </button>
                      )}
                      {loan.status === "APPROVED" && (
                        <button
                          type="button"
                          onClick={() => {
                            setUploadLoan(loan);
                            setProofFileName("");
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-brand-600 text-white hover:bg-brand-700 text-xs font-semibold"
                        >
                          <Upload className="w-3.5 h-3.5" />
                          Upload Bukti
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal 1: Rincian Pinjaman */}
      <Modal
        isOpen={Boolean(detailLoan)}
        onClose={() => setDetailLoan(null)}
        title="Rincian Pinjaman & Evaluasi DSR"
        description={detailLoan ? `Kode Transaksi ${detailLoan.transactionCode}` : undefined}
        maxWidth="2xl"
      >
        {detailLoan && (
          <div className="space-y-5 text-sm">
            {/* Personal Info */}
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-brand-600">
                Personal Info &amp; Gaji Bersih
              </h4>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <span className="text-xs text-slate-500 block">NIP</span>
                  <span className="font-mono font-semibold text-slate-900">{detailLoan.nip}</span>
                </div>
                <div>
                  <span className="text-xs text-slate-500 block">Nama</span>
                  <span className="font-semibold text-slate-900">{detailLoan.memberName}</span>
                </div>
                <div>
                  <span className="text-xs text-slate-500 block">Jabatan</span>
                  <span className="font-semibold text-slate-900">{detailLoan.memberPosition}</span>
                </div>
                <div>
                  <span className="text-xs text-slate-500 block">Gaji Bersih / Bln</span>
                  <span className="font-semibold text-slate-900">
                    {formatCurrency(detailLoan.memberMonthlySalary)}
                  </span>
                </div>
              </div>
            </div>

            {detailDsr && (
              <div
                className={`p-3.5 rounded-xl border text-xs flex flex-wrap items-center justify-between gap-3 ${
                  detailDsr.isEligible
                    ? "bg-emerald-50/70 border-emerald-200 text-emerald-900"
                    : "bg-amber-50 border-amber-200 text-amber-900"
                }`}
              >
                <div>
                  <p className="font-bold">
                    Rasio Potong Gaji (DSR): {detailDsr.dsrPercent}% dari batas maksimal{" "}
                    {detailDsr.maxDsrPercent}%
                  </p>
                  <p className="text-[11px] opacity-90">
                    Cicilan Aktif Lain: {formatCurrency(detailDsr.existingMonthlyInstallment)} +
                    Cicilan Ini: {formatCurrency(detailDsr.newMonthlyInstallment)} (Maks Aman:{" "}
                    {formatCurrency(detailDsr.maxAllowedInstallment)})
                  </p>
                </div>
                <Badge variant={detailDsr.isEligible ? "success" : "warning"}>
                  {detailDsr.isEligible ? "Layak DSR" : "Perlu Revisi DSR"}
                </Badge>
              </div>
            )}

            {detailBmpp && (
              <div
                className={`p-3.5 rounded-xl border text-xs flex flex-wrap items-center justify-between gap-3 ${
                  detailBmpp.isBmppCompliant && detailBmpp.hasSufficientCash
                    ? "bg-brand-50/70 border-brand-200 text-slate-900"
                    : "bg-rose-50 border-rose-200 text-rose-900"
                }`}
              >
                <div>
                  <p className="font-bold">
                    Kepatuhan Permenkop 8/2023: BMPP {detailBmpp.bmppUsagePercentOfEquity}% dari
                    Modal Sendiri (Batas{" "}
                    {detailBmpp.isRelatedParty ? "Pihak Terkait 10%" : "Anggota 15%"}:{" "}
                    {formatCurrency(detailBmpp.maxAllowedLoanBalance)})
                  </p>
                  <p className="text-[11px] text-slate-600">
                    Likuiditas Kas &amp; Bank Pasca-Cair:{" "}
                    {formatCurrency(detailBmpp.cashAfterDisbursement)} · Proyeksi Cash Ratio:{" "}
                    {detailBmpp.projectedCashRatioPercent}%
                  </p>
                </div>
                <Badge
                  variant={
                    detailBmpp.isBmppCompliant && detailBmpp.hasSufficientCash
                      ? "success"
                      : "danger"
                  }
                >
                  {detailBmpp.isBmppCompliant && detailBmpp.hasSufficientCash
                    ? "Sesuai BMPP & Likuiditas"
                    : "Melebihi Batas BMPP / Kas"}
                </Badge>
              </div>
            )}

            {/* Permintaan Pinjaman */}
            <div className="p-4 rounded-xl bg-white border border-slate-200 space-y-3">
              <h4 className="text-xs font-bold uppercase tracking-wider text-brand-600">
                Permintaan Pinjaman &amp; Rekening Pencairan
              </h4>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
                <div>
                  <span className="text-slate-500 block">Nominal Pinjaman</span>
                  <span className="font-bold text-slate-900 text-sm">
                    {formatCurrency(detailLoan.approvedAmount)}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block">Periode &amp; Metode Bunga</span>
                  <span className="font-semibold text-slate-900">
                    {detailLoan.tenorMonths} Bulan (
                    {detailLoan.interestMethod === "EFEKTIF" ? "Efektif Anuitas" : "Flat"})
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block">Total Bunga Pinjaman</span>
                  <span className="font-semibold text-slate-900">
                    {formatCurrency(detailLoan.totalInterest)}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block">Total yang Harus Dilunasi</span>
                  <span className="font-bold text-brand-700 text-sm">
                    {formatCurrency(detailLoan.totalPayable)}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block">Pembayaran Bulanan</span>
                  <span className="font-semibold text-slate-900">
                    {formatCurrency(detailLoan.monthlyInstallment)}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block">Biaya Administrasi</span>
                  <span className="font-semibold text-slate-900">
                    {formatCurrency(detailLoan.adminFee)}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block">Dana yang Diterima</span>
                  <span className="font-bold text-emerald-700 text-sm">
                    {formatCurrency(detailLoan.disbursedAmount)}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block">Rekening Penerima</span>
                  <span className="font-semibold text-slate-900">
                    {detailLoan.bankName} - {detailLoan.bankAccountNumber}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block">Atas Nama</span>
                  <span className="font-semibold text-slate-900">
                    {detailLoan.bankAccountHolder}
                  </span>
                </div>
              </div>
            </div>

            {/* Dokumen */}
            <div className="space-y-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-brand-600">
                Dokumen Pendukung
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {detailDocs.length === 0 ? (
                  <p className="text-xs text-slate-400">Tidak ada lampiran dokumen.</p>
                ) : (
                  detailDocs.map((doc) => (
                    <div
                      key={doc.id}
                      className="flex items-center justify-between p-2.5 rounded-lg border border-slate-200 bg-slate-50/70"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <FileText className="w-4 h-4 text-brand-600 shrink-0" />
                        <div className="truncate">
                          <p className="text-xs font-semibold text-slate-800 truncate">
                            {DOC_LABELS[doc.docType] ?? doc.docType}
                          </p>
                          <p className="text-[11px] text-slate-500 truncate">
                            {isStoredObjectKey(doc.fileName) ? (
                              <a
                                href={`/api/storage/presign?key=${encodeURIComponent(doc.fileName)}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-brand-700 font-semibold underline hover:text-brand-800"
                              >
                                Buka Dokumen (S3 Privat)
                              </a>
                            ) : (
                              doc.fileName
                            )}
                          </p>
                        </div>
                      </div>
                      <Badge variant={doc.status === "TERVERIFIKASI" ? "success" : "warning"}>
                        {doc.status === "TERVERIFIKASI" ? "Valid" : "Menunggu"}
                      </Badge>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Action buttons */}
            {detailLoan.status === "PENDING_APPROVAL" && (
              <div className="flex flex-wrap justify-end gap-2 pt-4 border-t border-slate-100">
                <button
                  type="button"
                  disabled={isPending}
                  onClick={() => handleDecision(detailLoan.id, "REJECTED")}
                  className="px-4 py-2 rounded-lg bg-rose-50 text-rose-700 hover:bg-rose-100 text-sm font-semibold"
                >
                  Tolak
                </button>
                <button
                  type="button"
                  onClick={() => openReviseModal(detailLoan)}
                  className="px-4 py-2 rounded-lg bg-amber-50 text-amber-800 hover:bg-amber-100 text-sm font-semibold"
                >
                  Revisi Nominal
                </button>
                <button
                  type="button"
                  disabled={isPending}
                  onClick={() => handleDecision(detailLoan.id, "APPROVED")}
                  className="px-4 py-2 rounded-lg bg-brand-600 text-white hover:bg-brand-700 text-sm font-semibold"
                >
                  Setujui Pinjaman
                </button>
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* Modal 2: Revisi Nominal Pinjaman + Simulasi Pembayaran Cicilan Anggota */}
      <Modal
        isOpen={Boolean(reviseLoan)}
        onClose={() => setReviseLoan(null)}
        title="Revisi Nominal Pinjaman & Simulasi Cicilan"
        description={
          reviseLoan
            ? `${reviseLoan.memberName} · Pengajuan awal ${formatCurrency(reviseLoan.requestedAmount)}`
            : undefined
        }
        maxWidth="2xl"
      >
        {reviseLoan && liveSimulation && (
          <form onSubmit={handleReviseSubmit} className="space-y-5">
            <input type="hidden" name="loanId" value={reviseLoan.id} />

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Nominal Pinjaman Revisi (Rp) *
                </label>
                <input
                  name="revisedAmount"
                  type="number"
                  min={500000}
                  step={100000}
                  required
                  value={revisedAmount}
                  onChange={(e) => setRevisedAmount(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm text-slate-900"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Periode Pinjaman (Bulan) *
                </label>
                <input
                  name="tenorMonths"
                  type="number"
                  min={1}
                  max={120}
                  required
                  value={revisedTenor}
                  onChange={(e) => setRevisedTenor(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm text-slate-900"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Metode Perhitungan Bunga *
                </label>
                <select
                  name="interestMethod"
                  value={revisedMethod}
                  onChange={(e) => setRevisedMethod(e.target.value as LoanInterestMethod)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white text-slate-900"
                >
                  <option value="FLAT">Flat Tetap</option>
                  <option value="EFEKTIF">Efektif (Anuitas)</option>
                </select>
              </div>
            </div>

            {reviseDsr && (
              <div
                className={`p-3 rounded-xl border text-xs flex flex-wrap items-center justify-between gap-2 ${
                  reviseDsr.isEligible
                    ? "bg-emerald-50/70 border-emerald-200 text-emerald-900"
                    : "bg-amber-50 border-amber-200 text-amber-900"
                }`}
              >
                <span>
                  Simulasi DSR Gaji: <strong>{reviseDsr.dsrPercent}%</strong> (Plafon Aman 40%:{" "}
                  {formatCurrency(reviseDsr.maxAllowedInstallment)}/bln)
                </span>
                <Badge variant={reviseDsr.isEligible ? "success" : "warning"}>
                  {reviseDsr.isEligible ? "Layak DSR" : "Melebihi DSR 40%"}
                </Badge>
              </div>
            )}

            {/* Simulasi Informasi Pinjaman */}
            <div className="p-4 rounded-xl bg-brand-50/70 border border-brand-200/80 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div>
                <span className="text-slate-500 block">Biaya Administrasi (1%)</span>
                <span className="font-bold text-slate-900">
                  {formatCurrency(liveSimulation.adminFee)}
                </span>
              </div>
              <div>
                <span className="text-slate-500 block">Tabungan Resiko (0.5%)</span>
                <span className="font-bold text-slate-900">
                  {formatCurrency(liveSimulation.riskSavings)}
                </span>
              </div>
              <div>
                <span className="text-slate-500 block">Bunga Pertahun / Perbulan</span>
                <span className="font-bold text-slate-900">
                  {liveSimulation.annualInterestRate}% / {liveSimulation.monthlyInterestRate}%
                </span>
              </div>
              <div>
                <span className="text-slate-500 block">Pokok Periode 1</span>
                <span className="font-bold text-slate-900">
                  {formatCurrency(liveSimulation.monthlyPrincipal)}
                </span>
              </div>
              <div>
                <span className="text-slate-500 block">Bunga Periode 1</span>
                <span className="font-bold text-slate-900">
                  {formatCurrency(liveSimulation.monthlyInterest)}
                </span>
              </div>
              <div>
                <span className="text-slate-500 block">Pembayaran Bulanan</span>
                <span className="font-bold text-brand-700">
                  {formatCurrency(liveSimulation.monthlyInstallment)}
                </span>
              </div>
              <div>
                <span className="text-slate-500 block">Dana Diterima</span>
                <span className="font-bold text-emerald-700">
                  {formatCurrency(liveSimulation.disbursedAmount)}
                </span>
              </div>
              <div>
                <span className="text-slate-500 block">Harus Dilunasi</span>
                <span className="font-bold text-slate-900">
                  {formatCurrency(liveSimulation.totalPayable)}
                </span>
              </div>
            </div>

            {/* Jadwal Simulasi Penuh */}
            <div className="space-y-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600">
                Jadwal Amortisasi Penuh ({liveSimulation.schedule.length} Periode)
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-56 overflow-y-auto pr-1">
                {liveSimulation.schedule.map((item) => (
                  <div
                    key={item.period}
                    className="p-3 rounded-lg border border-slate-200 bg-white flex items-center justify-between text-xs"
                  >
                    <div>
                      <p className="font-semibold text-slate-900">
                        Periode {item.period} · {formatShortDate(item.dueDate)}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        Pokok {formatCurrency(item.principal)} + Bunga{" "}
                        {formatCurrency(item.interest)}
                      </p>
                    </div>
                    <span className="font-bold text-brand-700">{formatCurrency(item.total)}</span>
                  </div>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Catatan Revisi
              </label>
              <input
                name="reviewNote"
                placeholder="Contoh: Disesuaikan berdasarkan batas DSR 40% gaji"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm text-slate-900"
              />
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setReviseLoan(null)}
                className="px-4 py-2 rounded-lg border border-slate-200 text-sm font-medium text-slate-600"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={isPending}
                className="px-4 py-2 rounded-lg bg-brand-600 text-white text-sm font-semibold hover:bg-brand-700 disabled:opacity-60"
              >
                {isPending ? "Menyimpan..." : "Simpan Revisi & Setujui"}
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Modal 3: Upload Bukti Transfer Pinjaman */}
      <Modal
        isOpen={Boolean(uploadLoan)}
        onClose={() => setUploadLoan(null)}
        title="Upload Bukti Transfer Pinjaman"
        maxWidth="md"
      >
        {uploadLoan && (
          <form onSubmit={handleUploadSubmit} className="space-y-4">
            <input type="hidden" name="loanId" value={uploadLoan.id} />

            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-500">Rekening Tujuan</span>
                <span className="font-semibold text-slate-900">{uploadLoan.bankName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Atas Nama Penerima</span>
                <span className="font-semibold text-slate-900">{uploadLoan.bankAccountHolder}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">No. Rekening</span>
                <span className="font-mono font-semibold text-slate-900">
                  {uploadLoan.bankAccountNumber}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Dana Diterima</span>
                <span className="font-bold text-emerald-700">
                  {formatCurrency(uploadLoan.disbursedAmount)}
                </span>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Rekening Asal KSP *
              </label>
              <select
                name="sourceAccount"
                required
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white text-slate-900"
              >
                <option value="BCA Operasional KSP - 001928374">
                  BCA Operasional KSP - 001928374
                </option>
                <option value="Mandiri Giro KSP - 124008819201">
                  Mandiri Giro KSP - 124008819201
                </option>
              </select>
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
                className="w-full text-sm text-slate-600 file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-brand-50 file:text-brand-700 hover:file:bg-brand-100"
              />
              <input type="hidden" name="transferProofRef" value={proofFileName} />
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setUploadLoan(null)}
                className="px-4 py-2 rounded-lg border border-slate-200 text-sm font-medium text-slate-600"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={isPending}
                className="px-4 py-2 rounded-lg bg-brand-600 text-white text-sm font-semibold hover:bg-brand-700 disabled:opacity-60"
              >
                {isPending
                  ? "Mengunggah..."
                  : `Simpan & Cairkan (${uploadLoan.tenorMonths} Jadwal)`}
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
