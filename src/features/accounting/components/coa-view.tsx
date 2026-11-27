"use client";

import React, { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Badge, Modal } from "@/shared";
import { formatCurrency } from "@/lib/utils";
import type { ChartOfAccount } from "@/db/schema";
import { upsertCoaAction } from "../actions";
import { Plus, Search, Edit3, CheckCircle2, AlertCircle } from "lucide-react";

interface CoaViewProps {
  coas: ChartOfAccount[];
  canManage: boolean;
}

const ACCOUNT_TYPES = ["ALL", "ASET", "KEWAJIBAN", "EKUITAS", "PENDAPATAN", "BEBAN"] as const;

export function CoaView({ coas, canManage }: CoaViewProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState<string>("ALL");
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editing, setEditing] = useState<ChartOfAccount | null>(null);
  const [selectedType, setSelectedType] = useState<string>("ASET");
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; message: string } | null>(
    null
  );

  const filtered = useMemo(() => {
    const q = search.toLowerCase();
    return coas.filter((c) => {
      const matchesSearch = c.code.toLowerCase().includes(q) || c.name.toLowerCase().includes(q);
      const matchesType = typeFilter === "ALL" || c.accountType === typeFilter;
      return matchesSearch && matchesType;
    });
  }, [coas, search, typeFilter]);

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    startTransition(async () => {
      const res = await upsertCoaAction(formData);
      if (res.success) {
        setIsFormOpen(false);
        setEditing(null);
        setFeedback({ type: "success", message: res.message ?? "Akun COA disimpan." });
        router.refresh();
      } else {
        setFeedback({ type: "error", message: res.error ?? "Gagal menyimpan akun COA." });
      }
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-brand-600">
            Akuntansi / Daftar Akun (COA)
          </p>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight">
            Chart of Accounts (COA) KSP
          </h2>
          <p className="text-sm text-slate-500">
            Master akun buku besar standar Koperasi Simpan Pinjam (ringkas tanpa kode GIFI/pajak
            asing).
          </p>
        </div>

        {canManage && (
          <button
            type="button"
            onClick={() => {
              setEditing(null);
              setSelectedType("ASET");
              setIsFormOpen(true);
            }}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-brand-600 text-white text-sm font-semibold hover:bg-brand-700 shadow-sm"
          >
            <Plus className="w-4 h-4" />
            <span>Tambah Akun COA</span>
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

      {/* Type Tabs */}
      <div className="bg-white p-2 rounded-xl border border-slate-200 shadow-sm inline-flex flex-wrap gap-1.5">
        {ACCOUNT_TYPES.map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTypeFilter(t)}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
              typeFilter === t
                ? "bg-brand-600 text-white shadow-sm"
                : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            {t === "ALL" ? "Semua Akun" : t}
          </button>
        ))}
      </div>

      {/* Search */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
        <div className="relative max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Cari kode akun atau nama akun..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-10 pr-4 py-2 rounded-lg border border-slate-200 text-sm text-slate-800"
          />
        </div>
      </div>

      {/* COA Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-500 uppercase">
                <th className="py-3.5 px-4">Kode Akun</th>
                <th className="py-3.5 px-4">Nama Akun</th>
                <th className="py-3.5 px-4">Kategori</th>
                <th className="py-3.5 px-4">Saldo Normal</th>
                <th className="py-3.5 px-4 text-right">Saldo Awal</th>
                <th className="py-3.5 px-4">Status</th>
                {canManage && <th className="py-3.5 px-4 text-right">Aksi</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((c) => (
                <tr key={c.id} className="hover:bg-slate-50/70">
                  <td className="py-3.5 px-4 font-mono text-xs font-bold text-brand-700">
                    {c.code}
                  </td>
                  <td className="py-3.5 px-4 font-semibold text-slate-900">{c.name}</td>
                  <td className="py-3.5 px-4">
                    <Badge variant="default">{c.accountType}</Badge>
                  </td>
                  <td className="py-3.5 px-4">
                    <Badge variant={c.normalBalance === "DEBIT" ? "gold" : "outline"}>
                      {c.normalBalance}
                    </Badge>
                  </td>
                  <td className="py-3.5 px-4 text-right font-medium text-slate-800">
                    {formatCurrency(c.openingBalance)}
                  </td>
                  <td className="py-3.5 px-4">
                    {c.isActive ? (
                      <Badge variant="success">Aktif</Badge>
                    ) : (
                      <Badge variant="default">Non-Aktif</Badge>
                    )}
                  </td>
                  {canManage && (
                    <td className="py-3.5 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => {
                          setEditing(c);
                          setSelectedType(c.accountType);
                          setIsFormOpen(true);
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-brand-50 text-brand-700 hover:bg-brand-100 text-xs font-semibold"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        Sunting
                      </button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal Tambah / Sunting COA */}
      <Modal
        isOpen={isFormOpen}
        onClose={() => {
          setIsFormOpen(false);
          setEditing(null);
        }}
        title={editing ? "Sunting Akun COA" : "Tambah Akun COA Baru"}
        maxWidth="md"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          {editing && <input type="hidden" name="id" value={editing.id} />}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Kode Akun *</label>
              <input
                name="code"
                required
                defaultValue={editing?.code ?? ""}
                placeholder="Contoh: 5210-06"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 font-mono text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Kategori *</label>
              <select
                name="accountType"
                value={selectedType}
                onChange={(e) => setSelectedType(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
              >
                <option value="ASET">ASET</option>
                <option value="KEWAJIBAN">KEWAJIBAN</option>
                <option value="EKUITAS">EKUITAS</option>
                <option value="PENDAPATAN">PENDAPATAN</option>
                <option value="BEBAN">BEBAN</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Nama Akun *</label>
            <input
              name="name"
              required
              defaultValue={editing?.name ?? ""}
              placeholder="Contoh: Beban Keamanan & Kebersihan"
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Saldo Normal *
              </label>
              <select
                name="normalBalance"
                defaultValue={
                  editing?.normalBalance ??
                  (selectedType === "ASET" || selectedType === "BEBAN" ? "DEBIT" : "KREDIT")
                }
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
              >
                <option value="DEBIT">DEBIT</option>
                <option value="KREDIT">KREDIT</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Saldo Awal (Rp)
              </label>
              <input
                name="openingBalance"
                type="number"
                min={0}
                defaultValue={editing?.openingBalance ?? 0}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
              />
            </div>
          </div>

          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input
              type="checkbox"
              name="isActive"
              defaultChecked={editing ? editing.isActive : true}
              className="w-4 h-4 rounded border-slate-300 text-brand-600"
            />
            <span>Status Aktif</span>
          </label>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={() => {
                setIsFormOpen(false);
                setEditing(null);
              }}
              className="px-4 py-2 rounded-lg border border-slate-200 text-sm font-medium text-slate-600"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={isPending}
              className="px-4 py-2 rounded-lg bg-brand-600 text-white text-sm font-semibold hover:bg-brand-700"
            >
              Simpan
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
