"use client";

import React, { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { CooperativeProfile } from "@/db/schema";
import { updateCooperativeProfileAction } from "../actions";
import { CheckCircle2, AlertCircle, Save, Building2 } from "lucide-react";

interface CooperativeProfileViewProps {
  profile: CooperativeProfile;
  canManage: boolean;
}

export function CooperativeProfileView({ profile, canManage }: CooperativeProfileViewProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; message: string } | null>(
    null
  );

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    startTransition(async () => {
      const res = await updateCooperativeProfileAction(formData);
      if (res.success) {
        setFeedback({ type: "success", message: res.message ?? "Profil koperasi disimpan." });
        router.refresh();
      } else {
        setFeedback({ type: "error", message: res.error ?? "Gagal menyimpan profil koperasi." });
      }
    });
  };

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-semibold uppercase tracking-wider text-brand-600">
          Master Data / Profil Koperasi
        </p>
        <h2 className="text-xl font-bold text-slate-900 tracking-tight">Profil Koperasi</h2>
        <p className="text-sm text-slate-500">
          Identitas tunggal koperasi/cabang aktif beserta rekening operasional pencairan.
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

      <form
        onSubmit={handleSubmit}
        className="bg-white rounded-xl border border-slate-200 shadow-sm p-6 space-y-5"
      >
        <input type="hidden" name="id" value={profile.id} />

        <div className="flex items-center gap-3 pb-4 border-b border-slate-100">
          <div className="w-11 h-11 rounded-xl bg-sundawa-navy text-sundawa-gold flex items-center justify-center">
            <Building2 className="w-5 h-5" aria-hidden="true" />
          </div>
          <div>
            <h3 className="text-base font-semibold text-slate-900">{profile.name}</h3>
            <p className="text-xs text-slate-500 font-mono">
              {profile.code} · {profile.bankName} {profile.accountNumber}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Nama Koperasi *
            </label>
            <input
              name="name"
              required
              disabled={!canManage}
              defaultValue={profile.name}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm text-slate-900 disabled:bg-slate-50"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Kode Koperasi *
            </label>
            <input
              name="code"
              required
              disabled={!canManage}
              defaultValue={profile.code}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 font-mono text-sm text-slate-900 disabled:bg-slate-50"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Bank Operasional *
            </label>
            <input
              name="bankName"
              required
              disabled={!canManage}
              defaultValue={profile.bankName}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm text-slate-900 disabled:bg-slate-50"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Account Number / No. Rekening *
            </label>
            <input
              name="accountNumber"
              required
              disabled={!canManage}
              defaultValue={profile.accountNumber}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 font-mono text-sm text-slate-900 disabled:bg-slate-50"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Email Resmi</label>
            <input
              name="email"
              type="email"
              disabled={!canManage}
              defaultValue={profile.email}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm text-slate-900 disabled:bg-slate-50"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Telepon</label>
            <input
              name="phone"
              disabled={!canManage}
              defaultValue={profile.phone}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm text-slate-900 disabled:bg-slate-50"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1">Alamat Kantor</label>
            <textarea
              name="address"
              rows={3}
              disabled={!canManage}
              defaultValue={profile.address}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm text-slate-900 disabled:bg-slate-50"
            />
          </div>
        </div>

        {canManage && (
          <div className="flex justify-end pt-3 border-t border-slate-100">
            <button
              type="submit"
              disabled={isPending}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-brand-600 text-white text-sm font-semibold hover:bg-brand-700 shadow-sm disabled:opacity-60"
            >
              <Save className="w-4 h-4" />
              <span>{isPending ? "Menyimpan..." : "Simpan Profil Koperasi"}</span>
            </button>
          </div>
        )}
      </form>
    </div>
  );
}
