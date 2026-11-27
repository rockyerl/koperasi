"use client";

import React, { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { AccountMapping, ChartOfAccount } from "@/db/schema";
import { saveAccountMappingsAction } from "../actions";
import { CheckCircle2, AlertCircle, Save } from "lucide-react";

interface AccountMappingViewProps {
  initialMappings: AccountMapping[];
  coaAccounts: ChartOfAccount[];
}

export function AccountMappingView({ initialMappings, coaAccounts }: AccountMappingViewProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [activeTab, setActiveTab] = useState<"SIMPANAN" | "PINJAMAN">("SIMPANAN");
  const [mappings, setMappings] = useState(
    initialMappings.map((m) => ({
      id: m.id,
      scope: m.scope,
      label: m.label,
      accountCode: m.accountCode,
      accountName: m.accountName,
    }))
  );
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; message: string } | null>(
    null
  );

  const visibleRows = mappings.filter((m) => m.scope === activeTab);

  const handleSelectCoa = (mappingId: string, selectedCode: string) => {
    const found = coaAccounts.find((c) => c.code === selectedCode);
    setMappings((prev) =>
      prev.map((m) =>
        m.id === mappingId
          ? {
              ...m,
              accountCode: selectedCode,
              accountName: found?.name ?? m.accountName,
            }
          : m
      )
    );
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    startTransition(async () => {
      const res = await saveAccountMappingsAction(
        visibleRows.map((r) => ({
          id: r.id,
          accountCode: r.accountCode,
          accountName: r.accountName,
        }))
      );
      if (res.success) {
        setFeedback({
          type: "success",
          message: res.message ?? "Pemetaan akun berhasil disimpan!",
        });
        router.refresh();
      } else {
        setFeedback({ type: "error", message: res.error ?? "Gagal menyimpan pemetaan akun." });
      }
    });
  };

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-semibold uppercase tracking-wider text-brand-600">
          Setting / Pemetaan Akun / {activeTab === "SIMPANAN" ? "Simpanan" : "Pinjaman"}
        </p>
        <h2 className="text-xl font-bold text-slate-900 tracking-tight">Pemetaan Akun (COA)</h2>
        <p className="text-sm text-slate-500">
          Pilih akun COA secara langsung (tanpa ketik manual) untuk Auto-Jurnal Simpanan dan
          Pinjaman KSP.
        </p>
      </div>

      <div className="bg-white p-2 rounded-xl border border-slate-200 shadow-sm inline-flex gap-1.5">
        <button
          type="button"
          onClick={() => setActiveTab("SIMPANAN")}
          className={`px-4 py-2 rounded-lg text-sm font-semibold transition-colors ${
            activeTab === "SIMPANAN"
              ? "bg-brand-600 text-white shadow-sm"
              : "text-slate-600 hover:bg-slate-100"
          }`}
        >
          Pemetaan Akun Simpanan
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("PINJAMAN")}
          className={`px-4 py-2 rounded-lg text-sm font-semibold transition-colors ${
            activeTab === "PINJAMAN"
              ? "bg-brand-600 text-white shadow-sm"
              : "text-slate-600 hover:bg-slate-100"
          }`}
        >
          Pemetaan Akun Pinjaman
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

      <form onSubmit={handleSave} className="space-y-5">
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm divide-y divide-slate-100">
          {visibleRows.map((row) => (
            <div key={row.id} className="p-5 grid grid-cols-1 md:grid-cols-3 gap-4 items-center">
              <div>
                <p className="text-sm font-semibold text-slate-900">{row.label}</p>
                <p className="text-xs text-slate-500">
                  Auto-jurnal modul {activeTab === "SIMPANAN" ? "Simpanan" : "Pinjaman"}
                </p>
              </div>
              <div className="md:col-span-2">
                <label className="block text-[11px] font-semibold text-slate-500 uppercase mb-1">
                  Pilih Akun Buku Besar (COA)
                </label>
                {coaAccounts.length > 0 ? (
                  <select
                    value={row.accountCode}
                    onChange={(e) => handleSelectCoa(row.id, e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white text-slate-900 focus:ring-2 focus:ring-brand-500 focus:outline-none"
                  >
                    {coaAccounts.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.code} - {c.name} ({c.accountType})
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    value={`${row.accountCode} - ${row.accountName}`}
                    readOnly
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-slate-50 text-sm text-slate-700"
                  />
                )}
              </div>
            </div>
          ))}
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={isPending}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-brand-600 text-white text-sm font-semibold hover:bg-brand-700 transition-colors shadow-sm disabled:opacity-60"
          >
            <Save className="w-4 h-4" />
            <span>{isPending ? "Menyimpan..." : "Simpan Pemetaan Akun"}</span>
          </button>
        </div>
      </form>
    </div>
  );
}
