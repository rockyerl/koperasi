"use client";

import React, { useMemo, useState } from "react";
import { Search } from "lucide-react";
import type { MemberHistoryItem } from "../service";
import { idr, inputClass } from "./ui";

const FILTERS = [
  { key: "ALL", label: "Semua" },
  { key: "SIMPANAN_MASUK", label: "Simpanan" },
  { key: "PENARIKAN", label: "Penarikan" },
  { key: "CICILAN", label: "Cicilan" },
  { key: "PINJAMAN", label: "Pinjaman" },
] as const;

const STATUS_LABEL: Record<string, string> = {
  PENDING: "Diproses",
  CONFIRMED: "Berhasil",
  APPROVED: "Disetujui",
  DISBURSED: "Cair",
  ACTIVE: "Aktif",
  REJECTED: "Ditolak",
  PENDING_APPROVAL: "Menunggu",
  PENDING_CONFIRMATION: "Diproses",
  PAID_OFF: "Lunas",
  REVISED: "Direvisi",
};

export function HistoryList({ items }: { items: MemberHistoryItem[] }) {
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<string>("ALL");

  const grouped = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const map = new Map<string, MemberHistoryItem[]>();
    for (const it of items) {
      if (filter !== "ALL" && it.category !== filter) continue;
      if (needle && !`${it.title} ${it.subtitle}`.toLowerCase().includes(needle)) continue;
      const list = map.get(it.monthGroup) ?? [];
      list.push(it);
      map.set(it.monthGroup, list);
    }
    return Array.from(map.entries());
  }, [items, q, filter]);

  return (
    <div className="space-y-4">
      <div className="relative">
        <Search
          className="w-4 h-4 text-sundawa-muted absolute left-3.5 top-1/2 -translate-y-1/2"
          aria-hidden="true"
        />
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Cari transaksi"
          aria-label="Cari transaksi"
          className={`${inputClass} pl-10`}
        />
      </div>

      <div className="flex gap-2 overflow-x-auto pb-1" role="group" aria-label="Filter kategori">
        {FILTERS.map((f) => (
          <button
            key={f.key}
            type="button"
            onClick={() => setFilter(f.key)}
            aria-pressed={filter === f.key}
            className={`shrink-0 min-h-9 px-3.5 rounded-full text-xs font-semibold ${
              filter === f.key
                ? "bg-brand-600 text-white"
                : "bg-white border border-sundawa-border text-sundawa-text"
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {grouped.length === 0 && (
        <p className="text-sm text-sundawa-muted text-center py-10">Belum ada transaksi.</p>
      )}

      {grouped.map(([month, list]) => (
        <section key={month} aria-label={month} className="space-y-2">
          <h2 className="text-sm font-bold text-sundawa-text">{month}</h2>
          <ul className="space-y-2">
            {list.map((it) => (
              <li
                key={it.id}
                className="bg-white rounded-xl border border-sundawa-border p-4 flex justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-sundawa-text">{it.title}</p>
                  <p className="text-xs text-sundawa-muted truncate">{it.subtitle}</p>
                  <p className="text-xs text-sundawa-muted mt-1 tabular-nums">
                    {it.date} &middot; {STATUS_LABEL[it.status] ?? it.status}
                  </p>
                </div>
                <p
                  className={`text-sm font-bold tabular-nums shrink-0 ${
                    it.isOutflow ? "text-rose-700" : "text-emerald-700"
                  }`}
                >
                  {it.isOutflow ? "-" : "+"}
                  {idr(it.amount)}
                </p>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
