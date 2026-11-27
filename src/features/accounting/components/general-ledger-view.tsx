"use client";

import React, { useMemo, useState } from "react";
import { Badge } from "@/shared";
import { formatCurrency, formatShortDate } from "@/lib/utils";
import type { ChartOfAccount } from "@/db/schema";
import type { GeneralLedgerLine } from "../service";
import { Calendar } from "lucide-react";

interface GeneralLedgerViewProps {
  coas: ChartOfAccount[];
  ledgerByAccount: Record<
    string,
    {
      openingBalance: number;
      normalBalance: string;
      lines: GeneralLedgerLine[];
      endingBalance: number;
    }
  >;
}

export function GeneralLedgerView({ coas, ledgerByAccount }: GeneralLedgerViewProps) {
  const [selectedCode, setSelectedCode] = useState(coas[1]?.code ?? coas[0]?.code ?? "");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");

  const selectedCoa = coas.find((c) => c.code === selectedCode) ?? null;
  const bucket = ledgerByAccount[selectedCode];

  const visibleLines = useMemo(() => {
    if (!bucket) return [];
    return bucket.lines.filter((l) => {
      if (startDate && l.entryDate < startDate) return false;
      if (endDate && l.entryDate > endDate) return false;
      return true;
    });
  }, [bucket, startDate, endDate]);

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-semibold uppercase tracking-wider text-brand-600">
          Akuntansi / Buku Besar (General Ledger)
        </p>
        <h2 className="text-xl font-bold text-slate-900 tracking-tight">Buku Besar (GL)</h2>
        <p className="text-sm text-slate-500">
          Rincian mutasi Debit, Kredit, dan saldo berjalan per akun COA secara otomatis.
        </p>
      </div>

      {/* Filter Account & Date Range */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex flex-col lg:flex-row items-center gap-4">
        <div className="flex-1 w-full">
          <label className="block text-[11px] font-semibold uppercase text-slate-500 mb-1">
            Pilih Akun COA
          </label>
          <select
            value={selectedCode}
            onChange={(e) => setSelectedCode(e.target.value)}
            className="w-full py-2 px-3 rounded-lg border border-slate-300 text-sm bg-white text-slate-900 font-medium"
          >
            {coas.map((c) => (
              <option key={c.code} value={c.code}>
                {c.code} - {c.name} ({c.accountType})
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto lg:pt-4">
          <span className="text-xs font-semibold text-slate-500 flex items-center gap-1">
            <Calendar className="w-3.5 h-3.5" />
            Periode:
          </span>
          <input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="py-2 px-3 rounded-lg border border-slate-200 text-sm bg-white"
          />
          <span className="text-xs text-slate-400">s/d</span>
          <input
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className="py-2 px-3 rounded-lg border border-slate-200 text-sm bg-white"
          />
        </div>
      </div>

      {/* Account Summary Strip */}
      {selectedCoa && bucket && (
        <div className="bg-brand-50/70 border border-brand-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-sm font-bold text-slate-900">
              {selectedCoa.code} - {selectedCoa.name}
            </p>
            <div className="flex items-center gap-2 mt-1">
              <Badge variant="default">{selectedCoa.accountType}</Badge>
              <Badge variant="gold">Saldo Normal: {selectedCoa.normalBalance}</Badge>
            </div>
          </div>
          <div className="flex items-center gap-6 text-right">
            <div>
              <span className="text-[11px] uppercase font-semibold text-slate-500 block">
                Saldo Awal
              </span>
              <span className="text-base font-bold text-slate-800">
                {formatCurrency(bucket.openingBalance)}
              </span>
            </div>
            <div>
              <span className="text-[11px] uppercase font-semibold text-brand-700 block">
                Saldo Akhir
              </span>
              <span className="text-xl font-bold text-brand-700">
                {formatCurrency(bucket.endingBalance)}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* GL Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-500 uppercase">
                <th className="py-3.5 px-4">Tanggal</th>
                <th className="py-3.5 px-4">No. Jurnal</th>
                <th className="py-3.5 px-4">Keterangan / Memo</th>
                <th className="py-3.5 px-4 text-right">Debit</th>
                <th className="py-3.5 px-4 text-right">Kredit</th>
                <th className="py-3.5 px-4 text-right">Saldo Berjalan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {visibleLines.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-slate-400">
                    Belum ada mutasi transaksi pada akun ini.
                  </td>
                </tr>
              ) : (
                visibleLines.map((line) => (
                  <tr key={line.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 text-slate-600">{formatShortDate(line.entryDate)}</td>
                    <td className="py-3 px-4 font-mono text-xs font-semibold text-brand-700">
                      {line.journalNumber}
                    </td>
                    <td className="py-3 px-4 text-slate-800">
                      {line.description}
                      {line.memo && line.memo !== line.description && (
                        <span className="block text-xs text-slate-400">{line.memo}</span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right font-medium text-slate-900">
                      {line.debit > 0 ? formatCurrency(line.debit) : "-"}
                    </td>
                    <td className="py-3 px-4 text-right font-medium text-slate-900">
                      {line.credit > 0 ? formatCurrency(line.credit) : "-"}
                    </td>
                    <td className="py-3 px-4 text-right font-bold text-slate-900">
                      {formatCurrency(line.runningBalance)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
