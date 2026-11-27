import React from "react";
import Link from "next/link";
import { ShieldAlert, ArrowLeft } from "lucide-react";

export default function ForbiddenPage() {
  return (
    <div className="min-h-[60vh] flex items-center justify-center p-4">
      <div className="max-w-md w-full bg-white rounded-2xl border border-rose-100 shadow-xl p-8 text-center space-y-5">
        <div className="w-16 h-16 rounded-2xl bg-rose-50 text-rose-600 border border-rose-100 flex items-center justify-center mx-auto shadow-inner">
          <ShieldAlert className="w-8 h-8" aria-hidden="true" />
        </div>

        <div className="space-y-2">
          <span className="text-xs font-mono font-bold text-rose-600 uppercase tracking-widest">
            Kode Status 403: Forbidden
          </span>
          <h2 className="text-2xl font-bold text-sundawa-text tracking-tight">Akses Ditolak</h2>
          <p className="text-sm text-sundawa-muted leading-relaxed">
            Role akun Anda saat ini tidak memiliki hak akses yang diperlukan untuk melihat halaman
            ini. Izin menu dikonfigurasi secara dinamis oleh Administrator melalui manajemen role.
          </p>
        </div>

        <div className="pt-2">
          <Link
            href="/dashboard"
            className="min-h-11 inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-brand-600 text-white text-sm font-semibold hover:bg-brand-700 transition-colors shadow-sm"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            <span>Kembali ke Beranda</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
