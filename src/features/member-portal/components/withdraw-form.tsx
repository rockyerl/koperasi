"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { submitMemberWithdrawalAction } from "../actions";
import type { MemberBankItem } from "../service";
import {
  ErrorBanner,
  Label,
  PinInput,
  SubmitLabel,
  SuccessSheet,
  idr,
  inputClass,
  primaryBtnClass,
  useActionForm,
} from "./ui";

const QUICK = [500_000, 1_000_000, 1_500_000, 2_000_000, 5_000_000];

export function WithdrawForm({ banks, available }: { banks: MemberBankItem[]; available: number }) {
  const router = useRouter();
  const [amount, setAmount] = useState(0);
  const [custom, setCustom] = useState(false);
  const [bankId, setBankId] = useState(banks[0]?.id ?? "");
  const [consent, setConsent] = useState(false);
  const f = useActionForm(submitMemberWithdrawalAction, {
    onDone: () => router.push("/anggota"),
  });

  return (
    <form
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        fd.set("amount", String(amount));
        fd.set("bankAccountId", bankId);
        fd.set("consentAccepted", String(consent));
        f.submit(fd);
      }}
    >
      <p className="text-xs text-sundawa-muted">
        Saldo Sukarela yang dapat ditarik:{" "}
        <strong className="text-sundawa-text tabular-nums">{idr(available)}</strong>
      </p>

      <div>
        <Label>Nominal Penarikan</Label>
        <div className="grid grid-cols-3 gap-2">
          {QUICK.map((q) => (
            <button
              key={q}
              type="button"
              disabled={q > available}
              onClick={() => {
                setAmount(q);
                setCustom(false);
              }}
              aria-pressed={!custom && amount === q}
              className={`min-h-11 rounded-lg text-xs font-semibold tabular-nums disabled:opacity-40 ${
                !custom && amount === q ? "bg-brand-600 text-white" : "bg-brand-100 text-brand-800"
              }`}
            >
              {idr(q)}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setCustom(true)}
            aria-pressed={custom}
            className={`min-h-11 rounded-lg text-xs font-semibold ${
              custom ? "bg-brand-600 text-white" : "bg-brand-100 text-brand-800"
            }`}
          >
            Lainnya
          </button>
        </div>
        {custom && (
          <input
            type="number"
            inputMode="numeric"
            min={50000}
            step={1000}
            value={amount || ""}
            onChange={(e) => setAmount(Number(e.target.value))}
            placeholder="Masukkan nominal"
            aria-label="Nominal lainnya"
            className={`${inputClass} mt-2 tabular-nums`}
          />
        )}
      </div>

      <div>
        <Label htmlFor="bank">Metode Penarikan (Rekening Tujuan)</Label>
        <select
          id="bank"
          value={bankId}
          onChange={(e) => setBankId(e.target.value)}
          className={inputClass}
        >
          {banks.map((b) => (
            <option key={b.id} value={b.id}>
              {b.bankName}: {b.maskedAccountNumber} a.n. {b.accountHolder}
            </option>
          ))}
        </select>
      </div>

      <div>
        <Label htmlFor="pin">PIN Transaksi (6 digit)</Label>
        <PinInput />
      </div>

      <label className="flex gap-3 items-start text-sm text-sundawa-text">
        <input
          type="checkbox"
          checked={consent}
          onChange={(e) => setConsent(e.target.checked)}
          className="mt-1 w-4 h-4"
        />
        <span>Saya menyetujui Ketentuan Layanan dan Kebijakan Privasi simpanan SIKO.</span>
      </label>

      <ErrorBanner message={f.error} />
      <button
        type="submit"
        disabled={f.pending || !consent || amount < 50000 || !bankId}
        className={primaryBtnClass}
      >
        <SubmitLabel pending={f.pending} label="Tarik Simpanan" />
      </button>

      {f.success && (
        <SuccessSheet title="Tarik Simpanan" message={f.success} onClose={f.closeSuccess} />
      )}
    </form>
  );
}
