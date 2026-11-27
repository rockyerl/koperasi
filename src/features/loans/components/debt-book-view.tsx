"use client";

import React, { useDeferredValue, useMemo, useState } from "react";
import { Badge, Modal } from "@/shared";
import { formatCurrency, formatShortDate } from "@/lib/utils";
import type { LoanRow, InstallmentRow } from "../service";
import { Eye, Search } from "lucide-react";

type DebtBookTab = "POKOK" | "BUNGA" | "INDIVIDU";

interface DebtBookViewProps {
  loans: LoanRow[];
  installments: InstallmentRow[];
}

export function DebtBookView({ loans, installments }: DebtBookViewProps) {
  const [activeTab, setActiveTab] = useState<DebtBookTab>("POKOK");
  const [search, setSearch] = useState("");
  const [monthFilter, setMonthFilter] = useState("ALL");
  const [selectedLoanId, setSelectedLoanId] = useState<string | null>(null);

  const deferredSearch = useDeferredValue(search);

  const months = useMemo(() => {
    const set = new Set(installments.map((i) => i.dueDate.slice(0, 7)));
    return Array.from(set).sort().reverse();
  }, [installments]);

  // Pre-index all installments by loanId once in O(I)
  const allInstByLoanId = useMemo(() => {
    const map = new Map<string, InstallmentRow[]>();
    for (const inst of installments) {
      let arr = map.get(inst.loanId);
      if (!arr) {
        arr = [];
        map.set(inst.loanId, arr);
      }
      arr.push(inst);
    }
    return map;
  }, [installments]);

  // Pre-aggregate month-filtered installments by loanId in a single O(I) pass
  const filteredInstAggByLoan = useMemo(() => {
    const map = new Map<
      string,
      {
        latestInst: InstallmentRow | null;
        paidPrincipal: number;
        paidInterest: number;
      }
    >();

    for (const inst of installments) {
      if (monthFilter !== "ALL" && !inst.dueDate.startsWith(monthFilter)) continue;

      let bucket = map.get(inst.loanId);
      if (!bucket) {
        bucket = { latestInst: null, paidPrincipal: 0, paidInterest: 0 };
        map.set(inst.loanId, bucket);
      }
      bucket.latestInst = inst;
      if (inst.status === "CONFIRMED") {
        bucket.paidPrincipal += inst.principalAmount;
        bucket.paidInterest += inst.interestAmount;
      }
    }

    return map;
  }, [installments, monthFilter]);

  const activeLoans = useMemo(() => {
    const q = deferredSearch.trim().toLowerCase();
    return loans.filter((l) => {
      if (l.status === "REJECTED" || l.status === "PENDING_APPROVAL") return false;
      return (
        !q ||
        l.memberName.toLowerCase().includes(q) ||
        l.nik.toLowerCase().includes(q) ||
        l.transactionCode.toLowerCase().includes(q)
      );
    });
  }, [loans, deferredSearch]);

  // O(L) single pass using O(1) Map lookup instead of O(L * I) nested filter
  const ledgerRows = useMemo(() => {
    const isPrincipal = activeTab !== "BUNGA";
    return activeLoans.map((loan, idx) => {
      const agg = filteredInstAggByLoan.get(loan.id);
      const latestInst = agg?.latestInst ?? null;

      const openingBalance = isPrincipal ? loan.approvedAmount : loan.totalInterest;
      const monthDue = latestInst
        ? isPrincipal
          ? latestInst.principalAmount
          : latestInst.interestAmount
        : isPrincipal
          ? Math.round(loan.approvedAmount / loan.tenorMonths)
          : Math.round(loan.totalInterest / loan.tenorMonths);
      const paidAmount = isPrincipal ? (agg?.paidPrincipal ?? 0) : (agg?.paidInterest ?? 0);
      const remaining = isPrincipal ? loan.remainingPrincipal : loan.remainingInterest;

      return {
        no: idx + 1,
        loan,
        openingBalance,
        monthDue,
        paidAmount,
        dueDate: latestInst?.dueDate ?? "-",
        paidDate: latestInst?.paidDate ?? "-",
        balance: Math.max(0, openingBalance - paidAmount),
        remaining,
      };
    });
  }, [activeLoans, filteredInstAggByLoan, activeTab]);

  const totals = useMemo(() => {
    return ledgerRows.reduce(
      (acc, r) => ({
        openingBalance: acc.openingBalance + r.openingBalance,
        monthDue: acc.monthDue + r.monthDue,
        paidAmount: acc.paidAmount + r.paidAmount,
        balance: acc.balance + r.balance,
        remaining: acc.remaining + r.remaining,
      }),
      { openingBalance: 0, monthDue: 0, paidAmount: 0, balance: 0, remaining: 0 }
    );
  }, [ledgerRows]);

  const loanById = useMemo(() => new Map(loans.map((l) => [l.id, l])), [loans]);
  const selectedLoan = selectedLoanId ? (loanById.get(selectedLoanId) ?? null) : null;
  const selectedLoanInstallments = useMemo(() => {
    if (!selectedLoanId) return [];
    return allInstByLoanId.get(selectedLoanId) ?? [];
  }, [allInstByLoanId, selectedLoanId]);

  const title =
    activeTab === "POKOK"
      ? "Buku Hutang Pokok"
      : activeTab === "BUNGA"
        ? "Buku Hutang Bunga"
        : "Buku Hutang Individu";

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-semibold uppercase tracking-wider text-brand-600">
          Pinjaman / Buku Hutang /{" "}
          {activeTab === "POKOK" ? "Pokok" : activeTab === "BUNGA" ? "Bunga" : "Individu"}
        </p>
        <h2 className="text-xl font-bold text-slate-900 tracking-tight">{title}</h2>
        <p className="text-sm text-slate-500">
          Laporan rekapitulasi saldo hutang pokok, bunga, dan kartu piutang per anggota koperasi.
        </p>
      </div>

      {/* Sub-tabs */}
      <div className="bg-white p-2 rounded-xl border border-slate-200 shadow-sm inline-flex flex-wrap gap-1.5">
        {[
          { key: "POKOK", label: "Buku Hutang Pokok" },
          { key: "BUNGA", label: "Buku Hutang Bunga" },
          { key: "INDIVIDU", label: "Individu" },
        ].map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setActiveTab(tab.key as DebtBookTab)}
            className={`px-4 py-2 rounded-lg text-sm font-semibold transition-colors ${
              activeTab === tab.key
                ? "bg-brand-600 text-white shadow-sm"
                : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Filters: Search & Bulan */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex flex-col sm:flex-row items-center gap-3">
        <div className="relative flex-1 w-full">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Cari NIK, nama anggota, atau ID transaksi..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-10 pr-4 py-2 rounded-lg border border-slate-200 text-sm text-slate-800"
          />
        </div>
        <div className="flex items-center gap-2 w-full sm:w-auto">
          <span className="text-xs font-semibold text-slate-500">Bulan:</span>
          <select
            value={monthFilter}
            onChange={(e) => setMonthFilter(e.target.value)}
            className="py-2 px-3 rounded-lg border border-slate-200 text-sm bg-white text-slate-800"
          >
            <option value="ALL">Semua Bulan</option>
            {months.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
        </div>
      </div>

      {activeTab !== "INDIVIDU" ? (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-500 uppercase tracking-wider">
                  <th className="py-3.5 px-3">No</th>
                  <th className="py-3.5 px-3">ID Transaksi</th>
                  <th className="py-3.5 px-3">Tanggal Pencairan</th>
                  <th className="py-3.5 px-3">NIK</th>
                  <th className="py-3.5 px-3">Nama Anggota</th>
                  <th className="py-3.5 px-3">Saldo Hutang</th>
                  <th className="py-3.5 px-3">Hutang Bulan Ini</th>
                  <th className="py-3.5 px-3">Pembayaran</th>
                  <th className="py-3.5 px-3">Jatuh Tempo</th>
                  <th className="py-3.5 px-3">Tanggal Bayar</th>
                  <th className="py-3.5 px-3">Saldo</th>
                  <th className="py-3.5 px-3">Sisa</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {ledgerRows.map((row) => (
                  <tr key={row.loan.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-3 text-slate-500">{row.no}</td>
                    <td className="py-3 px-3 font-mono text-xs font-semibold text-brand-700">
                      {row.loan.transactionCode}
                    </td>
                    <td className="py-3 px-3 text-slate-600">
                      {formatShortDate(row.loan.disbursedDate)}
                    </td>
                    <td className="py-3 px-3 font-mono text-xs text-slate-600">{row.loan.nik}</td>
                    <td className="py-3 px-3 font-semibold text-slate-900">
                      {row.loan.memberName}
                    </td>
                    <td className="py-3 px-3">{formatCurrency(row.openingBalance)}</td>
                    <td className="py-3 px-3">{formatCurrency(row.monthDue)}</td>
                    <td className="py-3 px-3 text-emerald-700 font-medium">
                      {formatCurrency(row.paidAmount)}
                    </td>
                    <td className="py-3 px-3 text-slate-600">{formatShortDate(row.dueDate)}</td>
                    <td className="py-3 px-3 text-slate-600">{formatShortDate(row.paidDate)}</td>
                    <td className="py-3 px-3 font-semibold">{formatCurrency(row.balance)}</td>
                    <td className="py-3 px-3 font-bold text-slate-900">
                      {formatCurrency(row.remaining)}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="bg-slate-100/80 border-t-2 border-slate-200 font-bold text-slate-900">
                  <td colSpan={5} className="py-3.5 px-3 text-right uppercase text-xs">
                    Total
                  </td>
                  <td className="py-3.5 px-3">{formatCurrency(totals.openingBalance)}</td>
                  <td className="py-3.5 px-3">{formatCurrency(totals.monthDue)}</td>
                  <td className="py-3.5 px-3 text-emerald-700">
                    {formatCurrency(totals.paidAmount)}
                  </td>
                  <td colSpan={2} />
                  <td className="py-3.5 px-3">{formatCurrency(totals.balance)}</td>
                  <td className="py-3.5 px-3">{formatCurrency(totals.remaining)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      ) : (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-500 uppercase tracking-wider">
                  <th className="py-3.5 px-4">NIK</th>
                  <th className="py-3.5 px-4">Nama Anggota</th>
                  <th className="py-3.5 px-4">Jabatan</th>
                  <th className="py-3.5 px-4">ID Transaksi</th>
                  <th className="py-3.5 px-4">Total Hutang</th>
                  <th className="py-3.5 px-4">Sisa Pokok</th>
                  <th className="py-3.5 px-4 text-right">Kartu Hutang</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {activeLoans.map((loan) => (
                  <tr key={loan.id} className="hover:bg-slate-50/70">
                    <td className="py-3.5 px-4 font-mono text-xs text-slate-600">{loan.nik}</td>
                    <td className="py-3.5 px-4 font-semibold text-slate-900">{loan.memberName}</td>
                    <td className="py-3.5 px-4 text-slate-600">{loan.memberPosition}</td>
                    <td className="py-3.5 px-4 font-mono text-xs text-brand-700">
                      {loan.transactionCode}
                    </td>
                    <td className="py-3.5 px-4 font-medium">{formatCurrency(loan.totalPayable)}</td>
                    <td className="py-3.5 px-4 font-bold text-slate-900">
                      {formatCurrency(loan.remainingPrincipal)}
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => setSelectedLoanId(loan.id)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-brand-50 text-brand-700 hover:bg-brand-100 text-xs font-semibold"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>Detail Individu</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Modal
        isOpen={Boolean(selectedLoan)}
        onClose={() => setSelectedLoanId(null)}
        title="Buku Hutang Individu"
        maxWidth="2xl"
      >
        {selectedLoan && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs">
              <div>
                <span className="text-slate-500 block">Nama Anggota</span>
                <span className="font-bold text-slate-900 text-sm">{selectedLoan.memberName}</span>
              </div>
              <div>
                <span className="text-slate-500 block">Jabatan</span>
                <span className="font-semibold text-slate-800 text-sm">
                  {selectedLoan.memberPosition}
                </span>
              </div>
              <div>
                <span className="text-slate-500 block">NIK</span>
                <span className="font-mono text-slate-800 text-sm">{selectedLoan.nik}</span>
              </div>
            </div>

            <div className="overflow-x-auto border border-slate-200 rounded-lg">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-500 uppercase">
                    <th className="py-2.5 px-3">Periode</th>
                    <th className="py-2.5 px-3">Pokok</th>
                    <th className="py-2.5 px-3">Bunga</th>
                    <th className="py-2.5 px-3">Total</th>
                    <th className="py-2.5 px-3">Jatuh Tempo</th>
                    <th className="py-2.5 px-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {selectedLoanInstallments.map((inst) => (
                    <tr key={inst.id}>
                      <td className="py-2.5 px-3 font-medium">Periode {inst.installmentNumber}</td>
                      <td className="py-2.5 px-3">{formatCurrency(inst.principalAmount)}</td>
                      <td className="py-2.5 px-3">{formatCurrency(inst.interestAmount)}</td>
                      <td className="py-2.5 px-3 font-semibold">
                        {formatCurrency(inst.totalAmount)}
                      </td>
                      <td className="py-2.5 px-3 text-slate-600">
                        {formatShortDate(inst.dueDate)}
                      </td>
                      <td className="py-2.5 px-3">
                        <Badge variant={inst.status === "CONFIRMED" ? "success" : "warning"}>
                          {inst.status === "CONFIRMED" ? "Lunas" : "Belum Lunas"}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
