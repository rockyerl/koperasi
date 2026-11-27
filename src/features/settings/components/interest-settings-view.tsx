"use client";

import React, { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { InterestSetting } from "@/db/schema";
import { saveInterestSettingsAction } from "../actions";
import { CheckCircle2, AlertCircle, Save, RotateCcw } from "lucide-react";

interface InterestSettingsViewProps {
  breadcrumb: string;
  title: string;
  description: string;
  initialSettings: InterestSetting[];
}

export function InterestSettingsView({
  breadcrumb,
  title,
  description,
  initialSettings,
}: InterestSettingsViewProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [rows, setRows] = useState(
    initialSettings.map((s) => ({
      id: s.id,
      label: s.label,
      category: s.category,
      interestType: s.interestType,
      ratePercent: s.ratePercent,
    }))
  );
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; message: string } | null>(
    null
  );

  const handleReset = () => {
    setRows(
      initialSettings.map((s) => ({
        id: s.id,
        label: s.label,
        category: s.category,
        interestType: s.interestType,
        ratePercent: s.ratePercent,
      }))
    );
    setFeedback(null);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    startTransition(async () => {
      const res = await saveInterestSettingsAction(
        rows.map((r) => ({
          id: r.id,
          interestType: r.interestType,
          ratePercent: Number(r.ratePercent),
        }))
      );
      if (res.success) {
        setFeedback({ type: "success", message: res.message ?? "Data anda berhasil disimpan!" });
        router.refresh();
      } else {
        setFeedback({ type: "error", message: res.error ?? "Gagal menyimpan pengaturan." });
      }
    });
  };

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-semibold uppercase tracking-wider text-brand-600">
          {breadcrumb}
        </p>
        <h2 className="text-xl font-bold text-slate-900 tracking-tight">{title}</h2>
        <p className="text-sm text-slate-500">{description}</p>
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
        <div className="grid grid-cols-1 gap-4">
          {rows.map((row, idx) => (
            <div
              key={row.id}
              className="bg-white rounded-xl border border-slate-200 shadow-sm p-6 space-y-4"
            >
              <h3 className="text-base font-semibold text-slate-900 border-b border-slate-100 pb-3">
                {row.label}
              </h3>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Kategori Bunga
                  </label>
                  <select
                    value={row.interestType}
                    onChange={(e) => {
                      const val = e.target.value;
                      setRows((prev) =>
                        prev.map((item, i) => (i === idx ? { ...item, interestType: val } : item))
                      );
                    }}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white text-slate-900 focus:ring-2 focus:ring-brand-500 focus:outline-none"
                  >
                    <option value="FLAT">Flat (% per tahun)</option>
                    <option value="EFEKTIF">Efektif / Anuitas</option>
                    <option value="PROGRESIF">Progresif Berdasarkan Saldo</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Besar Bunga (%)
                  </label>
                  <div className="relative">
                    <input
                      type="number"
                      step="0.1"
                      min={0}
                      max={24}
                      required
                      value={row.ratePercent}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        setRows((prev) =>
                          prev.map((item, i) => (i === idx ? { ...item, ratePercent: val } : item))
                        );
                      }}
                      className="w-full px-3 pr-10 py-2 rounded-lg border border-slate-300 text-sm text-slate-900 focus:ring-2 focus:ring-brand-500 focus:outline-none"
                    />
                    <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-semibold text-slate-400">
                      %
                    </span>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>

        <div className="flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-700 text-sm font-semibold hover:bg-slate-50 transition-colors"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Batal</span>
          </button>
          <button
            type="submit"
            disabled={isPending}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-brand-600 text-white text-sm font-semibold hover:bg-brand-700 transition-colors shadow-sm disabled:opacity-60"
          >
            <Save className="w-4 h-4" />
            <span>{isPending ? "Menyimpan..." : "Simpan"}</span>
          </button>
        </div>
      </form>
    </div>
  );
}
