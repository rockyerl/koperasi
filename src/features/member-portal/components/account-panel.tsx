"use client";

import React, { useState } from "react";
import { ChevronRight, LogOut, Trash2 } from "lucide-react";
import {
  addMemberBankAccountAction,
  changeMemberPasswordAction,
  deleteMemberBankAccountAction,
  deleteMemberSupportingDocAction,
  setupOrChangeMemberPinAction,
  updateMemberPersonalProfileAction,
  uploadMemberSupportingDocAction,
} from "../actions";
import { logoutAction } from "@/features/auth/actions";
import type { MemberPortalData } from "../service";
import {
  ErrorBanner,
  Label,
  Modal,
  SubmitLabel,
  SuccessSheet,
  inputClass,
  primaryBtnClass,
  useActionForm,
} from "./ui";

type Panel = null | "profile" | "banks" | "docs" | "pin" | "password";

export function AccountPanel({ data }: { data: MemberPortalData }) {
  const [panel, setPanel] = useState<Panel>(null);
  const close = () => setPanel(null);

  const rows: { key: Exclude<Panel, null>; label: string; group: string }[] = [
    { key: "profile", label: "Koperasi (Data Pribadi)", group: "Data Pribadi" },
    { key: "banks", label: "Informasi Bank", group: "Data Pribadi" },
    { key: "docs", label: "Dokumen Pendukung", group: "Data Pribadi" },
    { key: "password", label: "Kata Sandi", group: "Pengaturan" },
    {
      key: "pin",
      label: data.profile.hasPinConfigured ? "Ubah PIN 6 Digit" : "Atur PIN 6 Digit",
      group: "Pengaturan",
    },
  ];

  return (
    <div className="space-y-6">
      {["Data Pribadi", "Pengaturan"].map((g) => (
        <section key={g} className="space-y-2" aria-label={g}>
          <h2 className="text-sm font-bold text-sundawa-text">{g}</h2>
          <ul className="bg-white rounded-xl border border-sundawa-border divide-y divide-sundawa-border">
            {rows
              .filter((r) => r.group === g)
              .map((r) => (
                <li key={r.key}>
                  <button
                    type="button"
                    onClick={() => setPanel(r.key)}
                    className="w-full min-h-12 px-4 flex items-center justify-between text-sm text-sundawa-text"
                  >
                    {r.label}
                    <ChevronRight className="w-4 h-4 text-sundawa-muted" aria-hidden="true" />
                  </button>
                </li>
              ))}
          </ul>
        </section>
      ))}

      <form action={logoutAction}>
        <button
          type="submit"
          className="w-full min-h-12 rounded-xl border border-rose-200 bg-white text-rose-700 text-sm font-semibold flex items-center justify-center gap-2"
        >
          <LogOut className="w-4 h-4" aria-hidden="true" /> Keluar
        </button>
      </form>

      {panel === "profile" && <ProfileModal data={data} onClose={close} />}
      {panel === "banks" && <BanksModal data={data} onClose={close} />}
      {panel === "docs" && <DocsModal data={data} onClose={close} />}
      {panel === "pin" && <PinModal onClose={close} />}
      {panel === "password" && <PasswordModal onClose={close} />}
    </div>
  );
}

function ProfileModal({ data, onClose }: { data: MemberPortalData; onClose: () => void }) {
  const p = data.profile;
  const f = useActionForm(updateMemberPersonalProfileAction, { onDone: onClose });
  const ro = (k: string, v: string) => (
    <div className="flex justify-between text-sm gap-3">
      <span className="text-sundawa-muted">{k}</span>
      <span className="text-sundawa-text text-right">{v}</span>
    </div>
  );
  return (
    <Modal title="Informasi Pribadi" onClose={onClose}>
      <div className="space-y-2">
        {ro("ID Koperasi", p.nip)}
        {ro("Nama Lengkap", p.name)}
        {ro("Pekerjaan", p.position)}
        {ro("Email", p.email)}
      </div>
      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          f.submit(new FormData(e.currentTarget));
        }}
      >
        <div>
          <Label htmlFor="maritalStatus">Status Pernikahan</Label>
          <select
            id="maritalStatus"
            name="maritalStatus"
            defaultValue={p.maritalStatus}
            className={inputClass}
          >
            {["Belum Kawin", "Kawin", "Cerai Hidup", "Cerai Mati"].map((o) => (
              <option key={o}>{o}</option>
            ))}
          </select>
        </div>
        <div>
          <Label htmlFor="religion">Agama</Label>
          <select id="religion" name="religion" defaultValue={p.religion} className={inputClass}>
            {["Islam", "Kristen", "Katolik", "Hindu", "Buddha", "Konghucu"].map((o) => (
              <option key={o}>{o}</option>
            ))}
          </select>
        </div>
        <div>
          <Label htmlFor="address">Alamat</Label>
          <input
            id="address"
            name="address"
            defaultValue={p.address === "-" ? "" : p.address}
            required
            className={inputClass}
          />
        </div>
        <div>
          <Label htmlFor="phone">No. Telepon</Label>
          <input
            id="phone"
            name="phone"
            inputMode="tel"
            defaultValue={p.phone === "-" ? "" : p.phone}
            required
            className={inputClass}
          />
        </div>
        <ErrorBanner message={f.error} />
        <button type="submit" disabled={f.pending} className={primaryBtnClass}>
          <SubmitLabel pending={f.pending} label="Simpan" />
        </button>
      </form>
      {f.success && <SuccessSheet title="Berhasil" message={f.success} onClose={f.closeSuccess} />}
    </Modal>
  );
}

function BanksModal({ data, onClose }: { data: MemberPortalData; onClose: () => void }) {
  const add = useActionForm(addMemberBankAccountAction);
  const del = useActionForm(async (fd) => deleteMemberBankAccountAction(String(fd.get("id"))));
  return (
    <Modal title="Rekening Bank" onClose={onClose}>
      <ul className="divide-y divide-sundawa-border">
        {data.bankAccounts.map((b) => (
          <li key={b.id} className="py-3 flex items-center justify-between gap-3">
            <div>
              <p className="text-sm font-semibold text-sundawa-text">{b.accountHolder}</p>
              <p className="text-xs text-sundawa-muted tabular-nums">
                {b.bankName}: {b.maskedAccountNumber}
                {b.isPrimary ? " (Utama)" : ""}
              </p>
            </div>
            {b.id !== "master-primary" && data.bankAccounts.length > 1 && (
              <button
                type="button"
                aria-label={`Hapus rekening ${b.bankName}`}
                disabled={del.pending}
                onClick={() => {
                  const fd = new FormData();
                  fd.set("id", b.id);
                  del.submit(fd);
                }}
                className="p-2 rounded-lg text-rose-700 hover:bg-rose-50"
              >
                <Trash2 className="w-4 h-4" aria-hidden="true" />
              </button>
            )}
          </li>
        ))}
      </ul>
      <ErrorBanner message={del.error} />
      <form
        className="space-y-3 border-t border-sundawa-border pt-4"
        onSubmit={(e) => {
          e.preventDefault();
          const form = e.currentTarget;
          add.submit(new FormData(form));
          form.reset();
        }}
      >
        <h3 className="text-sm font-bold text-sundawa-text">Tambah Rekening Bank</h3>
        <select name="bankName" aria-label="Nama bank" className={inputClass} defaultValue="BCA">
          {["BCA", "Mandiri", "BRI", "BNI", "BSI", "BTN", "CIMB Niaga", "Permata"].map((o) => (
            <option key={o}>{o}</option>
          ))}
        </select>
        <input
          name="accountNumber"
          inputMode="numeric"
          required
          placeholder="Nomor rekening"
          aria-label="Nomor rekening"
          className={inputClass}
        />
        <input
          name="accountHolder"
          required
          placeholder="Nama pemilik rekening"
          aria-label="Nama pemilik rekening"
          className={inputClass}
        />
        <ErrorBanner message={add.error} />
        <button type="submit" disabled={add.pending} className={primaryBtnClass}>
          <SubmitLabel pending={add.pending} label="Tambah Rekening Bank" />
        </button>
      </form>
      {(add.success || del.success) && (
        <SuccessSheet
          title="Berhasil"
          message={add.success ?? del.success ?? ""}
          onClose={() => {
            add.closeSuccess();
            del.closeSuccess();
          }}
        />
      )}
    </Modal>
  );
}

function DocsModal({ data, onClose }: { data: MemberPortalData; onClose: () => void }) {
  const up = useActionForm(uploadMemberSupportingDocAction);
  const del = useActionForm(async (fd) => deleteMemberSupportingDocAction(String(fd.get("id"))));
  return (
    <Modal title="Dokumen Pendukung" onClose={onClose}>
      {data.documents.length === 0 && (
        <p className="text-sm text-sundawa-muted">Belum ada dokumen.</p>
      )}
      <ul className="divide-y divide-sundawa-border">
        {data.documents.map((d) => (
          <li key={d.id} className="py-3 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-sundawa-text truncate">{d.title}</p>
              <p className="text-xs text-sundawa-muted">
                {d.status === "TERVERIFIKASI" ? "Terverifikasi" : "Menunggu verifikasi"} &middot;{" "}
                {d.uploadedAt}
              </p>
              <a
                href={`/api/storage/presign?key=${encodeURIComponent(d.objectKey)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs text-brand-700 underline"
              >
                Lihat dokumen
              </a>
            </div>
            <button
              type="button"
              aria-label={`Hapus ${d.title}`}
              disabled={del.pending}
              onClick={() => {
                const fd = new FormData();
                fd.set("id", d.id);
                del.submit(fd);
              }}
              className="p-2 rounded-lg text-rose-700 hover:bg-rose-50"
            >
              <Trash2 className="w-4 h-4" aria-hidden="true" />
            </button>
          </li>
        ))}
      </ul>
      <form
        className="space-y-3 border-t border-sundawa-border pt-4"
        onSubmit={(e) => {
          e.preventDefault();
          const form = e.currentTarget;
          up.submit(new FormData(form));
          form.reset();
        }}
      >
        <select name="docType" aria-label="Jenis dokumen" className={inputClass} defaultValue="KTP">
          {["KTP", "KK", "SLIP_GAJI", "BUKU_REKENING", "NPWP"].map((o) => (
            <option key={o}>{o}</option>
          ))}
        </select>
        <input
          name="title"
          placeholder="Judul dokumen"
          aria-label="Judul dokumen"
          className={inputClass}
        />
        <input
          name="docFile"
          type="file"
          accept="image/*,application/pdf"
          required
          aria-label="Berkas dokumen"
          className={inputClass}
        />
        <ErrorBanner message={up.error ?? del.error} />
        <button type="submit" disabled={up.pending} className={primaryBtnClass}>
          <SubmitLabel pending={up.pending} label="Unggah Dokumen" />
        </button>
      </form>
      {(up.success || del.success) && (
        <SuccessSheet
          title="Berhasil"
          message={up.success ?? del.success ?? ""}
          onClose={() => {
            up.closeSuccess();
            del.closeSuccess();
          }}
        />
      )}
    </Modal>
  );
}

function PinModal({ onClose }: { onClose: () => void }) {
  const f = useActionForm(setupOrChangeMemberPinAction, { onDone: onClose });
  const pinField = (name: string, label: string) => (
    <div>
      <Label htmlFor={name}>{label}</Label>
      <input
        id={name}
        name={name}
        type="password"
        inputMode="numeric"
        pattern="\d{6}"
        maxLength={6}
        required
        autoComplete="off"
        className={`${inputClass} tracking-[0.4em] text-center tabular-nums`}
      />
    </div>
  );
  return (
    <Modal title="PIN Transaksi 6 Digit" onClose={onClose}>
      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          f.submit(new FormData(e.currentTarget));
        }}
      >
        <div>
          <Label htmlFor="currentCredential">PIN lama atau kata sandi akun</Label>
          <input
            id="currentCredential"
            name="currentCredential"
            type="password"
            required
            autoComplete="current-password"
            className={inputClass}
          />
        </div>
        {pinField("newPin", "PIN baru")}
        {pinField("confirmPin", "Konfirmasi PIN baru")}
        <ErrorBanner message={f.error} />
        <button type="submit" disabled={f.pending} className={primaryBtnClass}>
          <SubmitLabel pending={f.pending} label="Simpan PIN" />
        </button>
      </form>
      {f.success && <SuccessSheet title="Berhasil" message={f.success} onClose={f.closeSuccess} />}
    </Modal>
  );
}

function PasswordModal({ onClose }: { onClose: () => void }) {
  const f = useActionForm(changeMemberPasswordAction, { onDone: onClose });
  const field = (name: string, label: string, ac: string) => (
    <div>
      <Label htmlFor={name}>{label}</Label>
      <input
        id={name}
        name={name}
        type="password"
        required
        minLength={8}
        autoComplete={ac}
        className={inputClass}
      />
    </div>
  );
  return (
    <Modal title="Ubah Kata Sandi" onClose={onClose}>
      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          f.submit(new FormData(e.currentTarget));
        }}
      >
        {field("currentPassword", "Kata sandi saat ini", "current-password")}
        {field("newPassword", "Kata sandi baru", "new-password")}
        {field("confirmPassword", "Konfirmasi kata sandi baru", "new-password")}
        <ErrorBanner message={f.error} />
        <button type="submit" disabled={f.pending} className={primaryBtnClass}>
          <SubmitLabel pending={f.pending} label="Simpan" />
        </button>
      </form>
      {f.success && <SuccessSheet title="Berhasil" message={f.success} onClose={f.closeSuccess} />}
    </Modal>
  );
}
