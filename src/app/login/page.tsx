import React from "react";
import { LoginForm } from "@/features/auth";
import { isNeonAuthConfigured } from "@/lib/auth/jwks";
import { Landmark, ShieldCheck } from "lucide-react";

export default function LoginPage() {
  const showDemoAccounts =
    process.env.NODE_ENV !== "production" || process.env.NEXT_PUBLIC_SHOW_DEMO_ACCOUNTS === "true";
  const neonAuthEnabled = isNeonAuthConfigured();

  return (
    <main className="sundawa-dark-surface min-h-dvh bg-sundawa-navy flex flex-col justify-center items-center p-4 sm:p-6 selection:bg-sundawa-gold selection:text-sundawa-navy">
      <div className="w-full max-w-md">
        <div className="text-center mb-8 space-y-2">
          <div className="inline-flex items-center justify-center w-12 h-12 rounded-xl bg-sundawa-navy-light border border-sundawa-gold/40 text-sundawa-gold shadow-sm mb-2">
            <Landmark className="w-6 h-6" aria-hidden="true" />
          </div>
          <h1 className="text-2xl font-bold text-white tracking-tight">SIKO KSP Sundawa</h1>
          <p className="text-sm text-slate-300">
            Sistem Administrasi Simpan Pinjam dan Akuntansi Koperasi
          </p>
        </div>

        <div className="bg-white rounded-xl shadow-xl border border-sundawa-border overflow-hidden text-sundawa-text">
          <div className="h-1 w-full bg-sundawa-gold" aria-hidden="true" />
          <div className="p-6 sm:p-8">
            <div className="mb-6 pb-4 border-b border-sundawa-border">
              <h2 className="text-lg font-bold text-sundawa-text tracking-tight">
                Selamat Datang Kembali!
              </h2>
              <p className="text-xs text-sundawa-muted mt-1">
                Masukkan nomor keanggotaan (NIP) atau email untuk masuk ke Portal Anggota PWA maupun
                Backoffice Pengurus.
              </p>
            </div>

            <LoginForm showDemoAccounts={showDemoAccounts} neonAuthEnabled={neonAuthEnabled} />
          </div>
        </div>

        <footer className="mt-6 text-center text-xs text-slate-300 flex items-center justify-center gap-2">
          <ShieldCheck className="w-4 h-4 text-sundawa-gold shrink-0" aria-hidden="true" />
          <span>Otentikasi Neon Auth (EdDSA JWKS) &amp; proteksi RBAC Closed-Loop KSP</span>
        </footer>
      </div>
    </main>
  );
}
