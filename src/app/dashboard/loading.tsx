import React from "react";

export default function DashboardLoading() {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      aria-label="Memuat data halaman..."
      className="space-y-6 animate-pulse"
    >
      <div className="space-y-2">
        <div className="h-3 w-40 rounded bg-slate-200" />
        <div className="h-7 w-72 rounded-lg bg-slate-200" />
        <div className="h-4 w-96 max-w-full rounded bg-slate-100" />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[1, 2, 3, 4].map((idx) => (
          <div
            key={idx}
            className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm space-y-3"
          >
            <div className="h-3 w-28 rounded bg-slate-200" />
            <div className="h-7 w-36 rounded bg-slate-200" />
            <div className="h-3 w-24 rounded bg-slate-100" />
          </div>
        ))}
      </div>

      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="p-4 border-b border-slate-100 flex items-center justify-between gap-4">
          <div className="h-9 w-72 rounded-lg bg-slate-100" />
          <div className="h-9 w-36 rounded-lg bg-slate-100" />
        </div>
        <div className="divide-y divide-slate-100 p-4 space-y-3">
          {[1, 2, 3, 4, 5].map((row) => (
            <div key={row} className="h-10 w-full rounded bg-slate-50" />
          ))}
        </div>
      </div>
      <span className="sr-only">Memuat data halaman Koperasi Simpan Pinjam...</span>
    </div>
  );
}
