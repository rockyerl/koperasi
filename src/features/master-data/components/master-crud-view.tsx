"use client";

import React, { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Badge, Modal } from "@/shared";
import { formatCurrency } from "@/lib/utils";
import type { SubBusinessUnitRow } from "../service";
import type { BusinessUnit, Echelon } from "@/db/schema";
import {
  upsertBusinessUnitAction,
  deleteBusinessUnitAction,
  upsertSubBusinessUnitAction,
  deleteSubBusinessUnitAction,
  upsertEchelonAction,
  deleteEchelonAction,
  type MasterActionResult,
} from "../actions";
import { Plus, Search, Edit3, Trash2, CheckCircle2, AlertCircle } from "lucide-react";

type EntityKind = "businessUnit" | "subBusinessUnit" | "echelon";

interface MasterCrudViewProps {
  kind: EntityKind;
  breadcrumb: string;
  title: string;
  description: string;
  canManage: boolean;
  businessUnits?: BusinessUnit[];
  subBusinessUnits?: SubBusinessUnitRow[];
  echelons?: Echelon[];
}

interface GenericRecord {
  id: string;
  name: string;
  isActive: boolean;
  businessUnitId?: string | null;
  businessUnitName?: string;
  mandatoryDeduction?: number;
  voluntaryDeduction?: number;
}

export function MasterCrudView({
  kind,
  breadcrumb,
  title,
  description,
  canManage,
  businessUnits = [],
  subBusinessUnits = [],
  echelons = [],
}: MasterCrudViewProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [search, setSearch] = useState("");
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; message: string } | null>(
    null
  );
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editing, setEditing] = useState<GenericRecord | null>(null);
  const [deleting, setDeleting] = useState<GenericRecord | null>(null);

  const records: GenericRecord[] =
    kind === "businessUnit"
      ? businessUnits
      : kind === "subBusinessUnit"
        ? subBusinessUnits
        : echelons;

  const filtered = records.filter((r) => {
    const q = search.toLowerCase();
    return (
      r.name.toLowerCase().includes(q) || (r.businessUnitName?.toLowerCase().includes(q) ?? false)
    );
  });

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    startTransition(async () => {
      let res: MasterActionResult;
      if (kind === "businessUnit") res = await upsertBusinessUnitAction(formData);
      else if (kind === "subBusinessUnit") res = await upsertSubBusinessUnitAction(formData);
      else res = await upsertEchelonAction(formData);

      if (res.success) {
        setIsFormOpen(false);
        setEditing(null);
        setFeedback({ type: "success", message: res.message ?? "Data berhasil disimpan." });
        router.refresh();
      } else {
        setFeedback({ type: "error", message: res.error ?? "Gagal menyimpan data." });
      }
    });
  };

  const handleDelete = () => {
    if (!deleting) return;
    startTransition(async () => {
      let res: MasterActionResult;
      if (kind === "businessUnit") res = await deleteBusinessUnitAction(deleting.id);
      else if (kind === "subBusinessUnit") res = await deleteSubBusinessUnitAction(deleting.id);
      else res = await deleteEchelonAction(deleting.id);

      setDeleting(null);
      if (res.success) {
        setFeedback({ type: "success", message: res.message ?? "Data berhasil dihapus." });
        router.refresh();
      } else {
        setFeedback({ type: "error", message: res.error ?? "Gagal menghapus data." });
      }
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-brand-600">
            {breadcrumb}
          </p>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight">{title}</h2>
          <p className="text-sm text-slate-500">{description}</p>
        </div>

        {canManage && (
          <button
            type="button"
            onClick={() => {
              setEditing(null);
              setIsFormOpen(true);
            }}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-brand-600 text-white text-sm font-semibold hover:bg-brand-700 transition-colors shadow-sm"
          >
            <Plus className="w-4 h-4" />
            <span>Tambah</span>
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

      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
        <div className="relative max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder={`Cari ${title.toLowerCase()}...`}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-10 pr-4 py-2 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 text-slate-800"
          />
        </div>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-500 uppercase tracking-wider">
                <th className="py-3.5 px-4">Nama</th>
                {kind === "subBusinessUnit" && <th className="py-3.5 px-4">Unit Bisnis</th>}
                {kind === "echelon" && <th className="py-3.5 px-4">Potongan Wajib</th>}
                {kind === "echelon" && <th className="py-3.5 px-4">Potongan Sukarela</th>}
                <th className="py-3.5 px-4">Status</th>
                {canManage && <th className="py-3.5 px-4 text-right">Aksi</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-slate-400">
                    Belum ada data {title.toLowerCase()}.
                  </td>
                </tr>
              ) : (
                filtered.map((row) => (
                  <tr key={row.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3.5 px-4 font-semibold text-slate-900">{row.name}</td>
                    {kind === "subBusinessUnit" && (
                      <td className="py-3.5 px-4 text-slate-600">{row.businessUnitName}</td>
                    )}
                    {kind === "echelon" && (
                      <td className="py-3.5 px-4 font-medium text-slate-800">
                        {formatCurrency(row.mandatoryDeduction)}
                      </td>
                    )}
                    {kind === "echelon" && (
                      <td className="py-3.5 px-4 font-medium text-slate-800">
                        {formatCurrency(row.voluntaryDeduction)}
                      </td>
                    )}
                    <td className="py-3.5 px-4">
                      {row.isActive ? (
                        <Badge variant="success">Aktif</Badge>
                      ) : (
                        <Badge variant="default">Non-Aktif</Badge>
                      )}
                    </td>
                    {canManage && (
                      <td className="py-3.5 px-4 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setEditing(row);
                              setIsFormOpen(true);
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-brand-700 bg-brand-50 hover:bg-brand-100"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleting(row)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            Hapus
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <Modal
        isOpen={isFormOpen}
        onClose={() => {
          setIsFormOpen(false);
          setEditing(null);
        }}
        title={editing ? `Sunting ${title}` : `Tambah ${title}`}
        maxWidth="md"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          {editing && <input type="hidden" name="id" value={editing.id} />}

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Nama *</label>
            <input
              name="name"
              required
              defaultValue={editing?.name ?? ""}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm text-slate-900 focus:ring-2 focus:ring-brand-500 focus:outline-none"
            />
          </div>

          {kind === "subBusinessUnit" && (
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Unit Bisnis</label>
              <select
                name="businessUnitId"
                defaultValue={editing?.businessUnitId ?? ""}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white text-slate-900 focus:ring-2 focus:ring-brand-500 focus:outline-none"
              >
                <option value="">-- Pilih Unit Bisnis --</option>
                {businessUnits.map((bu) => (
                  <option key={bu.id} value={bu.id}>
                    {bu.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          {kind === "echelon" && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Potongan Wajib (Rp) *
                </label>
                <input
                  name="mandatoryDeduction"
                  type="number"
                  min={0}
                  required
                  defaultValue={editing?.mandatoryDeduction ?? 100000}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm text-slate-900 focus:ring-2 focus:ring-brand-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Potongan Sukarela (Rp) *
                </label>
                <input
                  name="voluntaryDeduction"
                  type="number"
                  min={0}
                  required
                  defaultValue={editing?.voluntaryDeduction ?? 50000}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm text-slate-900 focus:ring-2 focus:ring-brand-500 focus:outline-none"
                />
              </div>
            </div>
          )}

          <label className="flex items-center gap-2 text-sm text-slate-700 pt-1">
            <input
              type="checkbox"
              name="isActive"
              defaultChecked={editing ? editing.isActive : true}
              className="w-4 h-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
            />
            <span>Status Aktif</span>
          </label>

          <div className="flex justify-end gap-2 pt-4 border-t border-slate-100">
            <button
              type="button"
              onClick={() => {
                setIsFormOpen(false);
                setEditing(null);
              }}
              className="px-4 py-2 rounded-lg border border-slate-200 text-sm font-medium text-slate-600 hover:bg-slate-50"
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

      <Modal
        isOpen={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        title={`Hapus ${title}`}
        maxWidth="sm"
      >
        <div className="space-y-4">
          <p className="text-sm text-slate-600">
            Apakah Anda yakin ingin menghapus data{" "}
            <span className="font-semibold text-slate-900">{deleting?.name}</span>?
          </p>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setDeleting(null)}
              className="px-4 py-2 rounded-lg border border-slate-200 text-sm font-medium text-slate-600 hover:bg-slate-50"
            >
              Batal
            </button>
            <button
              type="button"
              disabled={isPending}
              onClick={handleDelete}
              className="px-4 py-2 rounded-lg bg-rose-600 text-white text-sm font-semibold hover:bg-rose-700 disabled:opacity-60"
            >
              {isPending ? "Menghapus..." : "Hapus"}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
