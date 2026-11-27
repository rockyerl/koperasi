"use client";

import React, { useState } from "react";
import { neonAuthClient } from "@/lib/auth/neon-client";
import { activateNeonMemberAction, loginAction, type ActionResult } from "../actions";
import {
  Lock,
  Mail,
  IdCard,
  Eye,
  EyeOff,
  Loader2,
  AlertCircle,
  Shield,
  Smartphone,
  Check,
  KeyRound,
  UserCheck,
} from "lucide-react";

interface LoginFormProps {
  showDemoAccounts?: boolean;
  neonAuthEnabled?: boolean;
}

export function LoginForm({ showDemoAccounts = false, neonAuthEnabled = false }: LoginFormProps) {
  const [mode, setMode] = useState<"LOGIN" | "ACTIVATE">("LOGIN");
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isOAuthLoading, setIsOAuthLoading] = useState(false);
  const [result, setResult] = useState<ActionResult | null>(null);

  function fillDemo(idOrEmail: string, p: string) {
    setMode("LOGIN");
    setIdentifier(idOrEmail);
    setPassword(p);
    setResult(null);
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setIsSubmitting(true);
    setResult(null);

    const formData = new FormData();
    formData.set("identifier", identifier);
    formData.set("email", identifier);
    formData.set("password", password);

    const res =
      mode === "ACTIVATE"
        ? await activateNeonMemberAction(formData)
        : await loginAction(null, formData);

    setIsSubmitting(false);

    if (res && !res.success) {
      setResult(res);
    }
  }

  async function handleGoogleSso() {
    setIsOAuthLoading(true);
    setResult(null);
    try {
      await neonAuthClient.signIn.social({
        provider: "google",
        callbackURL: `${window.location.origin}/api/auth/bridge`,
      });
    } catch (err) {
      setIsOAuthLoading(false);
      setResult({
        success: false,
        error:
          err instanceof Error
            ? err.message
            : "Gagal memulai autentikasi Google melalui Neon Auth.",
      });
    }
  }

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-1.5 p-1 rounded-lg bg-sundawa-bg border border-sundawa-border">
        <button
          type="button"
          onClick={() => {
            setMode("LOGIN");
            setResult(null);
          }}
          className={`py-2 px-3 rounded-md text-xs font-semibold transition-colors ${
            mode === "LOGIN"
              ? "bg-brand-600 text-white shadow-sm"
              : "text-sundawa-muted hover:text-sundawa-text"
          }`}
        >
          Masuk Akun
        </button>
        <button
          type="button"
          onClick={() => {
            setMode("ACTIVATE");
            setResult(null);
          }}
          className={`py-2 px-3 rounded-md text-xs font-semibold transition-colors inline-flex items-center justify-center gap-1.5 ${
            mode === "ACTIVATE"
              ? "bg-brand-600 text-white shadow-sm"
              : "text-sundawa-muted hover:text-sundawa-text"
          }`}
        >
          <UserCheck className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Aktivasi Undangan</span>
        </button>
      </div>

      {result && !result.success && (
        <div
          role="alert"
          className="p-4 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-sm flex items-start gap-3"
        >
          <AlertCircle className="w-5 h-5 shrink-0 text-rose-600 mt-0.5" aria-hidden="true" />
          <div className="space-y-1">
            <p className="font-semibold">{result.error}</p>
            {result.fieldErrors && (
              <ul className="list-disc list-inside text-xs space-y-0.5 text-rose-700">
                {Object.values(result.fieldErrors).map((err, i) => (
                  <li key={i}>{err}</li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label
            htmlFor="login-identifier"
            className="block text-xs font-semibold text-sundawa-text mb-1.5"
          >
            {mode === "ACTIVATE"
              ? "Email Anggota Terdaftar di KSP"
              : "Nomor Keanggotaan (NIP) atau Email"}
          </label>
          <div className="relative">
            {mode === "ACTIVATE" ? (
              <Mail
                className="w-4 h-4 text-sundawa-muted absolute left-3.5 top-1/2 -translate-y-1/2"
                aria-hidden="true"
              />
            ) : (
              <IdCard
                className="w-4 h-4 text-sundawa-muted absolute left-3.5 top-1/2 -translate-y-1/2"
                aria-hidden="true"
              />
            )}
            <input
              id="login-identifier"
              name="identifier"
              type={mode === "ACTIVATE" ? "email" : "text"}
              autoComplete="username"
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              required
              placeholder={
                mode === "ACTIVATE" ? "anggota@sundawa.id" : "Contoh: 0020110704 atau email"
              }
              className="w-full min-h-11 pl-10 pr-4 py-2.5 rounded-lg border border-sundawa-border text-sm text-sundawa-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 focus-visible:border-brand-600"
            />
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label
              htmlFor="login-password"
              className="block text-xs font-semibold text-sundawa-text"
            >
              {mode === "ACTIVATE" ? "Buat Kata Sandi Baru (Min. 8 Karakter)" : "Kata Sandi"}
            </label>
          </div>
          <div className="relative">
            <Lock
              className="w-4 h-4 text-sundawa-muted absolute left-3.5 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            />
            <input
              id="login-password"
              name="password"
              type={showPassword ? "text" : "password"}
              autoComplete={mode === "ACTIVATE" ? "new-password" : "current-password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              minLength={8}
              placeholder="Masukkan kata sandi"
              className="w-full min-h-11 pl-10 pr-11 py-2.5 rounded-lg border border-sundawa-border text-sm text-sundawa-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 focus-visible:border-brand-600"
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-sundawa-muted hover:text-sundawa-text p-1 rounded"
            >
              {showPassword ? (
                <EyeOff className="w-4 h-4" aria-hidden="true" />
              ) : (
                <Eye className="w-4 h-4" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        <button
          type="submit"
          disabled={isSubmitting || isOAuthLoading}
          className="w-full min-h-11 mt-2 py-2.5 px-4 rounded-lg bg-brand-600 hover:bg-brand-700 active:bg-brand-800 text-white font-semibold text-sm transition-colors shadow-sm flex items-center justify-center gap-2 disabled:opacity-60"
        >
          {isSubmitting ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              <span>Memverifikasi Sesi...</span>
            </>
          ) : mode === "ACTIVATE" ? (
            <span>Aktifkan Akun Anggota</span>
          ) : (
            <span>Masuk ke Aplikasi SIKO</span>
          )}
        </button>

        <p className="text-[11px] leading-relaxed text-sundawa-muted text-center">
          Dengan melanjutkan, Anda menyetujui Ketentuan Layanan dan Kebijakan Privasi Perlindungan
          Data Pribadi (UU PDP) Koperasi Sundawa.
        </p>
      </form>

      {neonAuthEnabled && mode === "LOGIN" && (
        <div className="space-y-3">
          <div className="relative flex items-center justify-center">
            <div className="border-t border-sundawa-border w-full" />
            <span className="bg-white px-3 text-[11px] font-medium text-sundawa-muted shrink-0">
              atau SSO Terkelola
            </span>
            <div className="border-t border-sundawa-border w-full" />
          </div>

          <button
            type="button"
            disabled={isSubmitting || isOAuthLoading}
            onClick={handleGoogleSso}
            className="w-full min-h-11 py-2.5 px-4 rounded-lg bg-white border border-sundawa-border hover:bg-sundawa-bg text-sundawa-text font-semibold text-sm transition-colors flex items-center justify-center gap-2 disabled:opacity-60"
          >
            {isOAuthLoading ? (
              <Loader2 className="w-4 h-4 animate-spin text-brand-600" aria-hidden="true" />
            ) : (
              <KeyRound className="w-4 h-4 text-brand-600" aria-hidden="true" />
            )}
            <span>Lanjutkan dengan Google (Neon Auth)</span>
          </button>
        </div>
      )}

      {showDemoAccounts && mode === "LOGIN" && (
        <div className="pt-4 border-t border-sundawa-border">
          <p className="text-xs font-semibold text-sundawa-muted text-center mb-3">
            Akun Lingkungan Pengembangan (Klik untuk Mengisi)
          </p>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => fillDemo("0020110704", "Password123!")}
              className={`min-h-11 p-2.5 rounded-lg border text-left transition-colors ${
                identifier === "0020110704"
                  ? "bg-brand-50 border-brand-500"
                  : "bg-sundawa-bg border-sundawa-border hover:bg-slate-100"
              }`}
            >
              <div className="flex items-center justify-between text-xs font-bold text-sundawa-text">
                <span className="flex items-center gap-1">
                  <Smartphone className="w-3.5 h-3.5 text-brand-600" aria-hidden="true" /> Anggota
                  PWA
                </span>
                {identifier === "0020110704" && (
                  <Check className="w-3.5 h-3.5 text-brand-600" aria-hidden="true" />
                )}
              </div>
              <p className="text-[11px] text-sundawa-muted mt-0.5 tabular-nums">
                NIP 0020110704 (PIN 123456)
              </p>
            </button>

            <button
              type="button"
              onClick={() => fillDemo("superadmin@sundawa.id", "Password123!")}
              className={`min-h-11 p-2.5 rounded-lg border text-left transition-colors ${
                identifier === "superadmin@sundawa.id"
                  ? "bg-amber-50/80 border-amber-300"
                  : "bg-sundawa-bg border-sundawa-border hover:bg-slate-100"
              }`}
            >
              <div className="flex items-center justify-between text-xs font-bold text-sundawa-text">
                <span className="flex items-center gap-1">
                  <Shield className="w-3.5 h-3.5 text-sundawa-bronze" aria-hidden="true" /> Super
                  Admin
                </span>
                {identifier === "superadmin@sundawa.id" && (
                  <Check className="w-3.5 h-3.5 text-sundawa-bronze" aria-hidden="true" />
                )}
              </div>
              <p className="text-[11px] text-sundawa-muted mt-0.5">Backoffice penuh</p>
            </button>

            <button
              type="button"
              onClick={() => fillDemo("admin@sundawa.id", "Password123!")}
              className={`min-h-11 p-2.5 rounded-lg border text-left transition-colors ${
                identifier === "admin@sundawa.id"
                  ? "bg-brand-50 border-brand-200"
                  : "bg-sundawa-bg border-sundawa-border hover:bg-slate-100"
              }`}
            >
              <div className="flex items-center justify-between text-xs font-bold text-sundawa-text">
                <span className="flex items-center gap-1">
                  <Shield className="w-3.5 h-3.5 text-brand-600" aria-hidden="true" /> Pengurus
                </span>
                {identifier === "admin@sundawa.id" && (
                  <Check className="w-3.5 h-3.5 text-brand-600" aria-hidden="true" />
                )}
              </div>
              <p className="text-[11px] text-sundawa-muted mt-0.5">Approval &amp; buku</p>
            </button>

            <button
              type="button"
              onClick={() => fillDemo("staff@sundawa.id", "Password123!")}
              className={`min-h-11 p-2.5 rounded-lg border text-left transition-colors ${
                identifier === "staff@sundawa.id"
                  ? "bg-emerald-50 border-emerald-300"
                  : "bg-sundawa-bg border-sundawa-border hover:bg-slate-100"
              }`}
            >
              <div className="flex items-center justify-between text-xs font-bold text-sundawa-text">
                <span className="flex items-center gap-1">
                  <Shield className="w-3.5 h-3.5 text-emerald-700" aria-hidden="true" /> Staf
                </span>
                {identifier === "staff@sundawa.id" && (
                  <Check className="w-3.5 h-3.5 text-emerald-700" aria-hidden="true" />
                )}
              </div>
              <p className="text-[11px] text-sundawa-muted mt-0.5">Operasional</p>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
