"use client";

import React, { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, CheckCircle2, Loader2, X } from "lucide-react";
import type { MemberPortalActionResult } from "../actions";

export const inputClass =
  "w-full min-h-11 px-3.5 py-2.5 rounded-lg border border-sundawa-border bg-white text-sm text-sundawa-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600";

export const primaryBtnClass =
  "w-full min-h-12 rounded-lg bg-brand-600 hover:bg-brand-700 text-white font-semibold text-sm transition-colors flex items-center justify-center gap-2 disabled:bg-slate-300 disabled:text-white";

export { idr } from "../format";

export function Label({ children, htmlFor }: { children: React.ReactNode; htmlFor?: string }) {
  return (
    <label htmlFor={htmlFor} className="block text-xs font-medium text-sundawa-muted mb-1.5">
      {children}
    </label>
  );
}

export function ErrorBanner({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <div
      role="alert"
      className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-xs flex gap-2"
    >
      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
      <span>{message}</span>
    </div>
  );
}

export function SuccessSheet({
  title,
  message,
  onClose,
}: {
  title: string;
  message: string;
  onClose: () => void;
}) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="success-sheet-title"
      className="fixed inset-0 z-50 bg-sundawa-navy/60 flex items-center justify-center p-6"
    >
      <div className="w-full max-w-xs bg-white rounded-2xl p-6 text-center space-y-4">
        <CheckCircle2 className="w-14 h-14 text-emerald-600 mx-auto" aria-hidden="true" />
        <div>
          <h2 id="success-sheet-title" className="text-lg font-bold text-sundawa-text">
            {title}
          </h2>
          <p className="text-sm text-sundawa-muted mt-1">{message}</p>
        </div>
        <button type="button" onClick={onClose} className={primaryBtnClass}>
          Tutup
        </button>
      </div>
    </div>
  );
}

export function PinInput({ name = "pin" }: { name?: string }) {
  return (
    <input
      id={name}
      name={name}
      type="password"
      inputMode="numeric"
      pattern="\d{6}"
      maxLength={6}
      autoComplete="off"
      required
      placeholder="6 digit PIN"
      className={`${inputClass} tracking-[0.4em] text-center tabular-nums`}
    />
  );
}

export function Modal({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="mp-modal-title"
      className="fixed inset-0 z-40 bg-sundawa-navy/60 flex items-end justify-center"
    >
      <div className="w-full max-w-md bg-white rounded-t-2xl p-5 space-y-4 max-h-[90dvh] overflow-y-auto">
        <div className="flex items-center justify-between">
          <h2 id="mp-modal-title" className="text-base font-bold text-sundawa-text">
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup"
            className="p-2 rounded-lg hover:bg-sundawa-bg"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

/**
 * Shared submit controller: runs a Server Action, shows error or success sheet, refreshes data.
 */
export function useActionForm(
  action: (fd: FormData) => Promise<MemberPortalActionResult>,
  opts?: { onDone?: () => void }
) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  function submit(fd: FormData) {
    setError(null);
    startTransition(async () => {
      const res = await action(fd);
      if (res.success) {
        setSuccess(res.message ?? "Berhasil");
        router.refresh();
      } else {
        setError(res.error ?? "Terjadi kesalahan");
      }
    });
  }

  function closeSuccess() {
    setSuccess(null);
    opts?.onDone?.();
  }

  return { pending, error, success, submit, closeSuccess, setError };
}

export function SubmitLabel({ pending, label }: { pending: boolean; label: string }) {
  return pending ? (
    <>
      <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
      <span>Memproses...</span>
    </>
  ) : (
    <span>{label}</span>
  );
}
