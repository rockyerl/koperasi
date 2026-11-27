"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { CloudUpload } from "lucide-react";
import { submitMemberSavingsDepositAction } from "../actions";
import {
  ErrorBanner,
  Label,
  SubmitLabel,
  SuccessSheet,
  idr,
  inputClass,
  primaryBtnClass,
  useActionForm,
} from "./ui";

const QUICK = [500_000, 1_000_000, 1_500_000, 2_000_000, 5_000_000];

export function DepositForm() {
  const router = useRouter();
  const [type, setType] = useState("SUKARELA_TRANSFER");
  const [amount, setAmount] = useState(0);
  const [custom, setCustom] = useState(false);
  const [fileName, setFileName] = useState("");
  const [consent, setConsent] = useState(false);
  const f = useActionForm(submitMemberSavingsDepositAction, {
    onDone: () => router.push("/anggota"),
  });

  return (
    <form
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        fd.set("type", type);
        fd.set("amount", String(amount));
        fd.set("consentAccepted", String(consent));
        f.submit(fd);
      }}
    >
      <div>
        <Label htmlFor="type">Jenis Simpanan</Label>
        <select
          id="type"
          value={type}
          onChange={(e) => setType(e.target.value)}
          className={inputClass}
        >
          <option value="SUKARELA_TRANSFER">Simpanan Sukarela</option>
          <option value="WAJIB">Simpanan Wajib</option>
        </select>
      </div>

      <div>
        <Label>Nominal Simpanan</Label>
        <div className="grid grid-cols-3 gap-2">
          {QUICK.map((q) => (
            <button
              key={q}
              type="button"
              onClick={() => {
                setAmount(q);
                setCustom(false);
              }}
              aria-pressed={!custom && amount === q}
              className={`min-h-11 rounded-lg text-xs font-semibold tabular-nums ${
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
            min={10000}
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
        <Label htmlFor="proofFile">Bukti Transfer</Label>
        <label
          htmlFor="proofFile"
          className="flex flex-col items-center justify-center gap-1 h-36 rounded-lg border border-dashed border-sundawa-border bg-white text-center px-3"
        >
          <CloudUpload className="w-6 h-6 text-sundawa-muted" aria-hidden="true" />
          <span className="text-sm text-sundawa-text">{fileName || "Pilih file atau foto"}</span>
          <span className="text-xs text-sundawa-muted">Maks: 10mb</span>
        </label>
        <input
          id="proofFile"
          name="proofFile"
          type="file"
          accept="image/*,application/pdf"
          required
          className="sr-only"
          onChange={(e) => setFileName(e.target.files?.[0]?.name ?? "")}
        />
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
        disabled={f.pending || !consent || amount < 10000}
        className={primaryBtnClass}
      >
        <SubmitLabel pending={f.pending} label="Tambah Simpanan" />
      </button>

      {f.success && <SuccessSheet title="Berhasil" message={f.success} onClose={f.closeSuccess} />}
    </form>
  );
}
