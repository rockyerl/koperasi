"use client";

import React, { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { submitMemberLoanApplicationAction } from "../actions";
import { calculateLoanSimulation } from "@/features/loans/calculations";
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

export function LoanForm({
  banks,
  annualRate,
  method,
  dsrCapacity,
}: {
  banks: MemberBankItem[];
  annualRate: number;
  method: "FLAT" | "EFEKTIF";
  dsrCapacity: number;
}) {
  const router = useRouter();
  const [amount, setAmount] = useState(5_000_000);
  const [tenor, setTenor] = useState(12);
  const [bankId, setBankId] = useState(banks[0]?.id ?? "");
  const [consent, setConsent] = useState(false);
  const f = useActionForm(submitMemberLoanApplicationAction, {
    onDone: () => router.push("/anggota/pinjaman"),
  });

  const sim = useMemo(
    () =>
      calculateLoanSimulation({
        principal: amount,
        tenorMonths: tenor,
        annualInterestRate: annualRate,
        interestMethod: method,
      }),
    [amount, tenor, annualRate, method]
  );
  const overDsr = sim.monthlyInstallment > dsrCapacity;

  return (
    <form
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        fd.set("requestedAmount", String(amount));
        fd.set("tenorMonths", String(tenor));
        fd.set("bankAccountId", bankId);
        fd.set("consentAccepted", String(consent));
        f.submit(fd);
      }}
    >
      <div>
        <Label htmlFor="amt">Nominal Pinjaman</Label>
        <input
          id="amt"
          type="number"
          inputMode="numeric"
          min={500000}
          step={100000}
          value={amount || ""}
          onChange={(e) => setAmount(Number(e.target.value))}
          className={`${inputClass} tabular-nums`}
        />
      </div>
      <div>
        <Label htmlFor="tenor">Tenor (bulan)</Label>
        <select
          id="tenor"
          value={tenor}
          onChange={(e) => setTenor(Number(e.target.value))}
          className={inputClass}
        >
          {[3, 6, 12, 18, 24, 36, 48, 60].map((t) => (
            <option key={t} value={t}>
              {t} bulan
            </option>
          ))}
        </select>
      </div>

      <div className="rounded-xl bg-white border border-sundawa-border p-4 text-sm space-y-1.5 tabular-nums">
        <Row
          k={`Bunga (${method === "FLAT" ? "Flat" : "Efektif"}) per tahun`}
          v={`${annualRate}%`}
        />
        <Row k="Cicilan per bulan" v={idr(sim.monthlyInstallment)} bold />
        <Row k="Total bunga" v={idr(sim.totalInterest)} />
        <Row k="Biaya admin + simpanan risiko" v={idr(sim.adminFee + sim.riskSavings)} />
        <Row k="Dana diterima" v={idr(sim.disbursedAmount)} />
        <p className={`text-xs pt-1 ${overDsr ? "text-rose-700" : "text-sundawa-muted"}`}>
          Batas cicilan tersisa (DSR 40% gaji): {idr(dsrCapacity)}/bln
          {overDsr ? ". Cicilan melebihi batas, kecilkan nominal atau perpanjang tenor." : ""}
        </p>
      </div>

      <div>
        <Label htmlFor="purpose">Tujuan Penggunaan</Label>
        <input
          id="purpose"
          name="purpose"
          required
          minLength={3}
          maxLength={200}
          className={inputClass}
        />
      </div>
      <div>
        <Label htmlFor="bank">Rekening Pencairan</Label>
        <select
          id="bank"
          value={bankId}
          onChange={(e) => setBankId(e.target.value)}
          className={inputClass}
        >
          {banks.map((b) => (
            <option key={b.id} value={b.id}>
              {b.bankName}: {b.maskedAccountNumber}
            </option>
          ))}
        </select>
      </div>
      <div>
        <Label htmlFor="ktpFile">KTP (opsional, maks 10mb)</Label>
        <input
          id="ktpFile"
          name="ktpFile"
          type="file"
          accept="image/*,application/pdf"
          className={inputClass}
        />
      </div>
      <div>
        <Label htmlFor="salarySlipFile">Slip Gaji (opsional, maks 10mb)</Label>
        <input
          id="salarySlipFile"
          name="salarySlipFile"
          type="file"
          accept="image/*,application/pdf"
          className={inputClass}
        />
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
        <span>Saya menyetujui Ketentuan Layanan dan Kebijakan Privasi pinjaman SIKO.</span>
      </label>

      <ErrorBanner message={f.error} />
      <button
        type="submit"
        disabled={f.pending || !consent || overDsr || !bankId}
        className={primaryBtnClass}
      >
        <SubmitLabel pending={f.pending} label="Ajukan Pinjaman" />
      </button>

      {f.success && <SuccessSheet title="Berhasil" message={f.success} onClose={f.closeSuccess} />}
    </form>
  );
}

function Row({ k, v, bold }: { k: string; v: string; bold?: boolean }) {
  return (
    <div className="flex justify-between gap-3">
      <span className="text-sundawa-muted">{k}</span>
      <span className={bold ? "font-bold text-sundawa-text" : "text-sundawa-text"}>{v}</span>
    </div>
  );
}
