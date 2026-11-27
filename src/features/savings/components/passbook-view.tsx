"use client";

import React, { useDeferredValue, useMemo, useState } from "react";
import { Badge, Modal } from "@/shared";
import { formatCurrency, formatShortDate } from "@/lib/utils";
import type { SavingsTransactionRow } from "../service";
import type { MemberRow } from "@/features/master-data";
import { Eye, Search, Calendar } from "lucide-react";

type PassbookTab = "POKOK" | "WAJIB" | "SUKARELA";

interface PassbookViewProps {
  transactions: SavingsTransactionRow[];
  members: MemberRow[];
}

export function PassbookView({ transactions, members }: PassbookViewProps) {
  const [activeTab, setActiveTab] = useState<PassbookTab>("POKOK");
  const [search, setSearch] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [detailMemberId, setDetailMemberId] = useState<string | null>(null);

  const deferredSearch = useDeferredValue(search);

  // Single O(T) pass grouping deposits, withdrawals, and history rows by memberId
  const txAggByMember = useMemo(() => {
    const map = new Map<
      string,
      { setoran: number; penarikan: number; rows: SavingsTransactionRow[] }
    >();

    for (const tx of transactions) {
      const typeMatches =
        activeTab === "SUKARELA"
          ? tx.type === "SUKARELA_PAYROLL" || tx.type === "SUKARELA_TRANSFER"
          : tx.type === activeTab;
      if (!typeMatches) continue;
      if (startDate && tx.transactionDate < startDate) continue;
      if (endDate && tx.transactionDate > endDate) continue;

      let bucket = map.get(tx.memberId);
      if (!bucket) {
        bucket = { setoran: 0, penarikan: 0, rows: [] };
        map.set(tx.memberId, bucket);
      }
      if (tx.direction === "SETORAN") {
        bucket.setoran += tx.amount;
      } else if (tx.direction === "PENARIKAN") {
        bucket.penarikan += tx.amount;
      }
      bucket.rows.push(tx);
    }

    return map;
  }, [transactions, activeTab, startDate, endDate]);

  // O(M) single pass using O(1) Map lookup instead of O(M * T) nested array filter
  const memberSummaries = useMemo(() => {
    const q = deferredSearch.trim().toLowerCase();
    return members
      .filter(
        (m) =>
          !q ||
          m.nip.toLowerCase().includes(q) ||
          m.name.toLowerCase().includes(q) ||
          m.echelonName.toLowerCase().includes(q)
      )
      .map((member, idx) => {
        const agg = txAggByMember.get(member.id);
        const setoran = agg?.setoran ?? 0;
        const penarikan = agg?.penarikan ?? 0;
        return {
          no: idx + 1,
          memberId: member.id,
          nip: member.nip,
          memberName: member.name,
          echelonName: member.echelonName,
          setoran,
          penarikan,
          saldo: Math.max(0, setoran - penarikan),
          txCount: agg?.rows.length ?? 0,
        };
      });
  }, [members, deferredSearch, txAggByMember]);

  const totals = useMemo(() => {
    return memberSummaries.reduce(
      (acc, m) => ({
        setoran: acc.setoran + m.setoran,
        penarikan: acc.penarikan + m.penarikan,
        saldo: acc.saldo + m.saldo,
      }),
      { setoran: 0, penarikan: 0, saldo: 0 }
    );
  }, [memberSummaries]);

  const memberById = useMemo(() => new Map(members.map((m) => [m.id, m])), [members]);
  const detailMember = detailMemberId ? (memberById.get(detailMemberId) ?? null) : null;
  const detailRows = useMemo(() => {
    if (!detailMemberId) return [];
    return txAggByMember.get(detailMemberId)?.rows ?? [];
  }, [txAggByMember, detailMemberId]);

  const tabLabel =
    activeTab === "POKOK"
      ? "Simpanan Pokok"
      : activeTab === "WAJIB"
        ? "Simpanan Wajib"
        : "Simpanan Sukarela";

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-semibold uppercase tracking-wider text-brand-600">
          Simpanan / Buku Tabungan
        </p>
        <h2 className="text-xl font-bold text-slate-900 tracking-tight">
          Buku Tabungan: {tabLabel}
        </h2>
        <p className="text-sm text-slate-500">
          Rekapitulasi setoran, penarikan, dan saldo {tabLabel.toLowerCase()} seluruh anggota
          koperasi.
        </p>
      </div>

      {/* Tabs Pokok / Wajib / Sukarela */}
      <div className="bg-white p-2 rounded-xl border border-slate-200 shadow-sm inline-flex flex-wrap gap-1.5">
        {(["POKOK", "WAJIB", "SUKARELA"] as PassbookTab[]).map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => setActiveTab(tab)}
            className={`px-4 py-2 rounded-lg text-sm font-semibold transition-colors ${
              activeTab === tab
                ? "bg-brand-600 text-white shadow-sm"
                : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            {tab === "POKOK"
              ? "Simpanan Pokok"
              : tab === "WAJIB"
                ? "Simpanan Wajib"
                : "Simpanan Sukarela"}
          </button>
        ))}
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white rounded-xl p-4 border border-slate-200 shadow-sm">
          <span className="text-xs font-semibold uppercase text-slate-500 block">
            Total Setoran
          </span>
          <span className="text-xl font-bold text-emerald-700 mt-1 block">
            {formatCurrency(totals.setoran)}
          </span>
        </div>
        <div className="bg-white rounded-xl p-4 border border-slate-200 shadow-sm">
          <span className="text-xs font-semibold uppercase text-slate-500 block">
            Total Penarikan
          </span>
          <span className="text-xl font-bold text-rose-600 mt-1 block">
            {formatCurrency(totals.penarikan)}
          </span>
        </div>
        <div className="bg-white rounded-xl p-4 border border-slate-200 shadow-sm">
          <span className="text-xs font-semibold uppercase text-slate-500 block">
            Total Saldo Bersih
          </span>
          <span className="text-xl font-bold text-brand-700 mt-1 block">
            {formatCurrency(totals.saldo)}
          </span>
        </div>
      </div>

      {/* Filter Bar (Search Anggota + Periode) */}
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

      {/* Member Passbook Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-500 uppercase tracking-wider">
                <th className="py-3.5 px-4 w-14">No</th>
                <th className="py-3.5 px-4">NIP</th>
                <th className="py-3.5 px-4">Nama Anggota</th>
                <th className="py-3.5 px-4">Eselon</th>
                <th className="py-3.5 px-4">Setoran</th>
                <th className="py-3.5 px-4">Penarikan</th>
                <th className="py-3.5 px-4">Saldo</th>
                <th className="py-3.5 px-4 text-right">Mutasi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {memberSummaries.map((m) => (
                <tr key={m.memberId} className="hover:bg-slate-50/70">
                  <td className="py-3.5 px-4 text-slate-500">{m.no}</td>
                  <td className="py-3.5 px-4 font-mono text-xs text-slate-700">{m.nip}</td>
                  <td className="py-3.5 px-4 font-semibold text-slate-900">{m.memberName}</td>
                  <td className="py-3.5 px-4 text-slate-600">{m.echelonName}</td>
                  <td className="py-3.5 px-4 font-medium text-emerald-700">
                    {formatCurrency(m.setoran)}
                  </td>
                  <td className="py-3.5 px-4 font-medium text-rose-600">
                    {formatCurrency(m.penarikan)}
                  </td>
                  <td className="py-3.5 px-4 font-bold text-slate-900">
                    {formatCurrency(m.saldo)}
                  </td>
                  <td className="py-3.5 px-4 text-right">
                    <button
                      type="button"
                      onClick={() => setDetailMemberId(m.memberId)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-brand-50 text-brand-700 hover:bg-brand-100 text-xs font-semibold"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>Detail ({m.txCount})</span>
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal Detail Transaksi Buku Tabungan Anggota */}
      <Modal
        isOpen={Boolean(detailMemberId)}
        onClose={() => setDetailMemberId(null)}
        title={`Detail ${tabLabel}`}
        description={detailMember ? `${detailMember.name} · NIP ${detailMember.nip}` : undefined}
        maxWidth="2xl"
      >
        <div className="overflow-x-auto border border-slate-200 rounded-lg">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-500 uppercase">
                <th className="py-2.5 px-3">Tanggal</th>
                <th className="py-2.5 px-3">Jenis</th>
                <th className="py-2.5 px-3">Nominal</th>
                <th className="py-2.5 px-3">Saldo</th>
                <th className="py-2.5 px-3">Catatan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {detailRows.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-slate-400">
                    Belum ada mutasi {tabLabel.toLowerCase()} pada periode ini.
                  </td>
                </tr>
              ) : (
                detailRows.map((r) => (
                  <tr key={r.id}>
                    <td className="py-2.5 px-3 text-slate-600">
                      {formatShortDate(r.transactionDate)}
                    </td>
                    <td className="py-2.5 px-3">
                      <Badge variant={r.direction === "PENARIKAN" ? "danger" : "success"}>
                        {r.direction}
                      </Badge>
                    </td>
                    <td className="py-2.5 px-3 font-medium">{formatCurrency(r.amount)}</td>
                    <td className="py-2.5 px-3 font-semibold text-slate-900">
                      {formatCurrency(r.balanceAfter)}
                    </td>
                    <td className="py-2.5 px-3 text-slate-500 text-xs">{r.notes ?? "-"}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Modal>
    </div>
  );
}
