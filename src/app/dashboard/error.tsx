"use client";

import React from "react";
import { AlertCircle, RefreshCw } from "lucide-react";

export default function DashboardError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div
      role="alert"
      className="max-w-lg mx-auto my-16 bg-white rounded-xl border border-rose-200 shadow-sm p-6 text-center space-y-4"
    >
      <div className="w-12 h-12 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center mx-auto">
        <AlertCircle className="w-6 h-6" aria-hidden="true" />
      </div>
      <div className="space-y-1">
        <h2 className="text-lg font-bold text-sundawa-text">Gagal Memuat Data Halaman</h2>
        <p className="text-sm text-sundawa-muted">
          Permintaan data belum berhasil diproses. Silakan muat ulang halaman untuk mencoba kembali.
        </p>
        {error.digest && (
          <p className="text-[11px] font-mono text-sundawa-muted">Referensi: {error.digest}</p>
        )}
      </div>
      <button
        type="button"
        onClick={reset}
        className="min-h-11 inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-brand-600 hover:bg-brand-700 text-white text-sm font-semibold transition-colors"
      >
        <RefreshCw className="w-4 h-4" aria-hidden="true" />
        <span>Muat Ulang Halaman</span>
      </button>
    </div>
  );
}
