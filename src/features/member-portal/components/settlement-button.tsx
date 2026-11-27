"use client";

import React, { useState } from "react";
import { submitMemberEarlySettlementAction } from "../actions";
import type { MemberBankItem } from "../service";
import {
  ErrorBanner,
  Label,
  Modal,
  PinInput,
  SubmitLabel,
  SuccessSheet,
  idr,
  inputClass,
  primaryBtnClass,
  useActionForm,
} from "./ui";

export function SettlementButton({
  loanId,
  remaining,
  banks,
}: {
  loanId: string;
  remaining: number;
  banks: MemberBankItem[];
}) {
  const [open, setOpen] = useState(false);
  const [bankId, setBankId] = useState(banks[0]?.id ?? "");
  const f = useActionForm(submitMemberEarlySettlementAction, { onDone: () => setOpen(false) });

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="min-h-11 w-full rounded-lg border border-brand-600 text-brand-700 text-sm font-semibold"
      >
        Ajukan Pelunasan Dipercepat
      </button>
      {open && (
        <Modal title="Pelunasan Dipercepat" onClose={() => setOpen(false)}>
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              const fd = new FormData(e.currentTarget);
              fd.set("loanId", loanId);
              fd.set("bankAccountId", bankId);
              f.submit(fd);
            }}
          >
            <p className="text-sm text-sundawa-muted">
              Sisa pokok <strong className="tabular-nums">{idr(remaining)}</strong> ditambah penalti
              3%. Total akhir dihitung Pengurus saat persetujuan.
            </p>
            <div>
              <Label htmlFor="sbank">Rekening Pembayaran</Label>
              <select
                id="sbank"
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
              <Label htmlFor="pin">PIN Transaksi (6 digit)</Label>
              <PinInput />
            </div>
            <ErrorBanner message={f.error} />
            <button type="submit" disabled={f.pending} className={primaryBtnClass}>
              <SubmitLabel pending={f.pending} label="Kirim Pengajuan" />
            </button>
          </form>
          {f.success && (
            <SuccessSheet title="Berhasil" message={f.success} onClose={f.closeSuccess} />
          )}
        </Modal>
      )}
    </>
  );
}
