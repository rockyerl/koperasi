"use client";

import React, { useDeferredValue, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Badge, Modal } from "@/shared";
import { formatCurrency, maskNik } from "@/lib/utils";
import type { MemberRow } from "../service";
import type { BusinessUnit, Echelon } from "@/db/schema";
import {
  upsertMemberAction,
  sendMemberInvitationAction,
  sendAllInvitationsAction,
  settleMemberExitAction,
} from "../actions";
import {
  Search,
  Send,
  UserPlus,
  Edit3,
  CheckCircle2,
  AlertCircle,
  MailCheck,
  LogOut,
} from "lucide-react";

interface MembersViewProps {
  initialMembers: MemberRow[];
  businessUnits: BusinessUnit[];
  echelons: Echelon[];
  canManage: boolean;
}

export function MembersView({
  initialMembers,
  businessUnits,
  echelons,
  canManage,
}: MembersViewProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; message: string } | null>(
    null
  );

  const [inviteTarget, setInviteTarget] = useState<MemberRow | null>(null);
  const [exitTarget, setExitTarget] = useState<MemberRow | null>(null);
  const [isBulkInviteOpen, setIsBulkInviteOpen] = useState(false);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingMember, setEditingMember] = useState<MemberRow | null>(null);

  const deferredSearch = useDeferredValue(search);

  const filtered = useMemo(() => {
    const q = deferredSearch.trim().toLowerCase();
    return initialMembers.filter((m) => {
      const matchesSearch =
        !q ||
        m.nip.toLowerCase().includes(q) ||
        m.name.toLowerCase().includes(q) ||
        m.businessUnitName.toLowerCase().includes(q) ||
        m.email.toLowerCase().includes(q) ||
        m.position.toLowerCase().includes(q);
      const matchesStatus = statusFilter === "ALL" || m.status === statusFilter;
      return matchesSearch && matchesStatus;
    });
  }, [initialMembers, deferredSearch, statusFilter]);

  const handleConfirmSingleInvite = () => {
    if (!inviteTarget) return;
    startTransition(async () => {
      const res = await sendMemberInvitationAction(inviteTarget.id);
      setInviteTarget(null);
      if (res.success) {
        setFeedback({ type: "success", message: res.message ?? "Undangan berhasil dikirim." });
        router.refresh();
      } else {
        setFeedback({ type: "error", message: res.error ?? "Gagal mengirim undangan." });
      }
    });
  };

  const handleConfirmBulkInvite = () => {
    startTransition(async () => {
      const res = await sendAllInvitationsAction();
      setIsBulkInviteOpen(false);
      if (res.success) {
        setFeedback({ type: "success", message: res.message ?? "Undangan massal terkirim." });
        router.refresh();
      } else {
        setFeedback({ type: "error", message: res.error ?? "Gagal mengirim undangan massal." });
      }
    });
  };

  const handleConfirmExitSettlement = () => {
    if (!exitTarget) return;
    startTransition(async () => {
      const res = await settleMemberExitAction(exitTarget.id);
      setExitTarget(null);
      if (res.success) {
        setFeedback({
          type: "success",
          message: res.message ?? "Settlement keanggotaan selesai diproses.",
        });
        router.refresh();
      } else {
        setFeedback({
          type: "error",
          message: res.error ?? "Gagal memproses settlement anggota keluar.",
        });
      }
    });
  };

  const handleSubmitForm = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    startTransition(async () => {
      const res = await upsertMemberAction(formData);
      if (res.success) {
        setIsFormOpen(false);
        setEditingMember(null);
        setFeedback({ type: "success", message: res.message ?? "Data anggota disimpan." });
        router.refresh();
      } else {
        setFeedback({ type: "error", message: res.error ?? "Gagal menyimpan anggota." });
      }
    });
  };

  const renderStatusBadge = (status: string) => {
    switch (status) {
      case "AKTIF":
        return <Badge variant="success">Aktif</Badge>;
      case "TIDAK_AKTIF":
        return <Badge variant="default">Tidak Aktif</Badge>;
      case "DITANGGUHKAN":
        return <Badge variant="danger">Ditangguhkan</Badge>;
      default:
        return <Badge variant="outline">{status}</Badge>;
    }
  };

  const renderInvitationBadge = (status: string) => {
    switch (status) {
      case "TERDAFTAR":
        return <Badge variant="success">Terdaftar</Badge>;
      case "TERKIRIM":
        return <Badge variant="gold">Terkirim</Badge>;
      default:
        return <Badge variant="warning">Belum Dikirim</Badge>;
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-brand-600">
            Master Data / Anggota
          </p>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight">Master Data Anggota</h2>
          <p className="text-sm text-slate-500">
            Kelola profil anggota, gaji bersih acuan DSR pinjaman, aktivasi akun, dan settlement
            anggota keluar (resign/pensiun).
          </p>
        </div>

        {canManage && (
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => setIsBulkInviteOpen(true)}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white border border-slate-300 text-slate-700 text-sm font-semibold hover:bg-slate-50 transition-colors"
            >
              <MailCheck className="w-4 h-4 text-brand-600" />
              <span>Kirim Undangan ke Semua</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setEditingMember(null);
                setIsFormOpen(true);
              }}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-brand-600 text-white text-sm font-semibold hover:bg-brand-700 transition-colors shadow-sm"
            >
              <UserPlus className="w-4 h-4" />
              <span>Tambah Anggota</span>
            </button>
          </div>
        )}
      </div>

      {feedback && (
        <div
          className={`p-4 rounded-xl text-sm flex items-start gap-3 border ${
            feedback.type === "success"
              ? "bg-emerald-50 border-emerald-200 text-emerald-800"
              : "bg-rose-50 border-rose-200 text-rose-800"
          }`}
        >
          {feedback.type === "success" ? (
            <CheckCircle2 className="w-5 h-5 shrink-0 text-emerald-600 mt-0.5" />
          ) : (
            <AlertCircle className="w-5 h-5 shrink-0 text-rose-600 mt-0.5" />
          )}
          <div className="flex-1 font-medium">{feedback.message}</div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-xs font-bold underline"
          >
            Tutup
          </button>
        </div>
      )}

      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex flex-col sm:flex-row items-center gap-3">
        <div className="relative flex-1 w-full">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Cari NIP, nama anggota, unit bisnis, jabatan, atau email..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-10 pr-4 py-2 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 text-slate-800"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="w-full sm:w-48 py-2 px-3 rounded-lg border border-slate-200 text-sm bg-white text-slate-800 focus:outline-none focus:ring-2 focus:ring-brand-500"
        >
          <option value="ALL">Semua Status</option>
          <option value="AKTIF">Aktif</option>
          <option value="TIDAK_AKTIF">Tidak Aktif</option>
          <option value="DITANGGUHKAN">Ditangguhkan</option>
        </select>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-500 uppercase tracking-wider">
                <th className="py-3.5 px-4">NIP</th>
                <th className="py-3.5 px-4">Nama</th>
                <th className="py-3.5 px-4">Unit &amp; Jabatan</th>
                <th className="py-3.5 px-4">Eselon</th>
                <th className="py-3.5 px-4">Gaji Bersih</th>
                <th className="py-3.5 px-4">Pengiriman</th>
                <th className="py-3.5 px-4">Status Anggota</th>
                {canManage && <th className="py-3.5 px-4 text-right">Aksi</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={canManage ? 8 : 7} className="py-10 text-center text-slate-400">
                    Tidak ada data anggota yang sesuai pencarian.
                  </td>
                </tr>
              ) : (
                filtered.map((m) => (
                  <tr key={m.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3.5 px-4 font-mono text-xs text-slate-700">
                      {m.nip}
                      <span
                        className="block text-[11px] text-slate-400"
                        title="NIK disamarkan sesuai UU PDP No. 27/2022"
                      >
                        NIK {maskNik(m.nik)}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 font-semibold text-slate-900">
                      <span className="inline-flex flex-wrap items-center gap-1.5">
                        <span>{m.name}</span>
                        {m.isRelatedParty && <Badge variant="gold">Pihak Terkait (BMPP 10%)</Badge>}
                      </span>
                      <span className="block text-xs font-normal text-slate-500">{m.email}</span>
                    </td>
                    <td className="py-3.5 px-4 text-slate-600">
                      {m.businessUnitName}
                      <span className="block text-xs text-slate-400">{m.position}</span>
                    </td>
                    <td className="py-3.5 px-4 text-slate-600">{m.echelonName}</td>
                    <td className="py-3.5 px-4 font-medium text-slate-800">
                      {formatCurrency(m.monthlySalary)}
                    </td>
                    <td className="py-3.5 px-4">{renderInvitationBadge(m.invitationStatus)}</td>
                    <td className="py-3.5 px-4">{renderStatusBadge(m.status)}</td>
                    {canManage && (
                      <td className="py-3.5 px-4 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setInviteTarget(m)}
                            title="Kirim Undangan"
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-brand-50 text-brand-700 hover:bg-brand-100 text-xs font-semibold transition-colors"
                          >
                            <Send className="w-3.5 h-3.5" />
                            <span>Undang</span>
                          </button>
                          {m.status !== "TIDAK_AKTIF" && (
                            <button
                              type="button"
                              onClick={() => setExitTarget(m)}
                              title="Settlement Anggota Keluar (Resign / Pensiun)"
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-50 text-amber-800 hover:bg-amber-100 text-xs font-semibold transition-colors"
                            >
                              <LogOut className="w-3.5 h-3.5" />
                              <span>Settlement Keluar</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setEditingMember(m);
                              setIsFormOpen(true);
                            }}
                            title="Sunting Anggota"
                            className="p-1.5 rounded-lg text-slate-500 hover:text-brand-600 hover:bg-slate-100 transition-colors"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal: Settlement Anggota Keluar (DEC-KSP-03) */}
      <Modal
        isOpen={Boolean(exitTarget)}
        onClose={() => setExitTarget(null)}
        title="Settlement Penutupan Keanggotaan (Resign / Pensiun)"
        maxWidth="md"
      >
        <div className="space-y-4">
          <p className="text-sm text-slate-600">
            Proses settlement keluar untuk{" "}
            <strong className="text-slate-900">{exitTarget?.name}</strong> (NIP{" "}
            <span className="font-mono text-xs">{exitTarget?.nip}</span>)?
          </p>
          <div className="p-3.5 rounded-xl bg-amber-50/80 border border-amber-200 text-xs text-amber-900 space-y-1.5">
            <p className="font-bold">Prosedur Otomatis Kompensasi Simpanan vs Pinjaman:</p>
            <p>
              1. Seluruh saldo <strong>Simpanan Pokok, Wajib, dan Sukarela</strong> anggota
              dijumlahkan secara otomatis.
            </p>
            <p>
              2. Jika masih terdapat sisa pokok pinjaman aktif, sistem melakukan{" "}
              <strong>net-off (potong simpanan)</strong> dan menjurnal pelunasan otomatis. Jika
              simpanan kurang dari sisa hutang, settlement ditahan sampai selisih dilunasi.
            </p>
            <p>
              3. Sisa saldo bersih (net payout) otomatis masuk ke daftar{" "}
              <strong>Pencairan Simpanan Siap Transfer</strong> dan status anggota diubah menjadi{" "}
              <strong>Tidak Aktif</strong>.
            </p>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setExitTarget(null)}
              className="px-4 py-2 rounded-lg border border-slate-200 text-sm font-medium text-slate-600 hover:bg-slate-50"
            >
              Batal
            </button>
            <button
              type="button"
              disabled={isPending}
              onClick={handleConfirmExitSettlement}
              className="px-4 py-2 rounded-lg bg-brand-600 text-white text-sm font-semibold hover:bg-brand-700 disabled:opacity-60"
            >
              {isPending ? "Memproses Settlement..." : "Jalankan Settlement Keluar"}
            </button>
          </div>
        </div>
      </Modal>

      {/* Modal: Konfirmasi Kirim Undangan Satuan */}
      <Modal
        isOpen={Boolean(inviteTarget)}
        onClose={() => setInviteTarget(null)}
        title="Konfirmasi Kirim Undangan"
        maxWidth="sm"
      >
        <div className="space-y-4">
          <p className="text-sm text-slate-600">
            Apakah Anda yakin ingin mengirim undangan ke{" "}
            <span className="font-semibold text-slate-900">{inviteTarget?.name}</span> (
            <span className="font-mono text-xs">{inviteTarget?.email}</span>)?
          </p>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setInviteTarget(null)}
              className="px-4 py-2 rounded-lg border border-slate-200 text-sm font-medium text-slate-600 hover:bg-slate-50"
            >
              Batal
            </button>
            <button
              type="button"
              disabled={isPending}
              onClick={handleConfirmSingleInvite}
              className="px-4 py-2 rounded-lg bg-brand-600 text-white text-sm font-semibold hover:bg-brand-700 disabled:opacity-60"
            >
              {isPending ? "Mengirim..." : "Ya, Kirim Undangan"}
            </button>
          </div>
        </div>
      </Modal>

      {/* Modal: Konfirmasi Kirim Undangan ke Semua */}
      <Modal
        isOpen={isBulkInviteOpen}
        onClose={() => setIsBulkInviteOpen(false)}
        title="Kirim Undangan ke Semua Anggota"
        maxWidth="sm"
      >
        <div className="space-y-4">
          <p className="text-sm text-slate-600">
            Undangan aktivasi akan dikirim ke seluruh anggota yang belum berstatus{" "}
            <strong>Terdaftar</strong>. Lanjutkan?
          </p>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setIsBulkInviteOpen(false)}
              className="px-4 py-2 rounded-lg border border-slate-200 text-sm font-medium text-slate-600 hover:bg-slate-50"
            >
              Batal
            </button>
            <button
              type="button"
              disabled={isPending}
              onClick={handleConfirmBulkInvite}
              className="px-4 py-2 rounded-lg bg-brand-600 text-white text-sm font-semibold hover:bg-brand-700 disabled:opacity-60"
            >
              {isPending ? "Mengirim..." : "Kirim ke Semua"}
            </button>
          </div>
        </div>
      </Modal>

      {/* Modal: Tambah / Sunting Anggota */}
      <Modal
        isOpen={isFormOpen}
        onClose={() => {
          setIsFormOpen(false);
          setEditingMember(null);
        }}
        title={editingMember ? "Sunting Data Anggota" : "Tambah Anggota Baru"}
        maxWidth="lg"
      >
        <form onSubmit={handleSubmitForm} className="space-y-4">
          {editingMember && <input type="hidden" name="id" value={editingMember.id} />}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">NIP *</label>
              <input
                name="nip"
                required
                defaultValue={editingMember?.nip ?? ""}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm text-slate-900 focus:ring-2 focus:ring-brand-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">NIK *</label>
              <input
                name="nik"
                required
                defaultValue={editingMember?.nik ?? ""}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm text-slate-900 focus:ring-2 focus:ring-brand-500 focus:outline-none"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Nama Lengkap *
              </label>
              <input
                name="name"
                required
                defaultValue={editingMember?.name ?? ""}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm text-slate-900 focus:ring-2 focus:ring-brand-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Unit Bisnis</label>
              <select
                name="businessUnitId"
                defaultValue={editingMember?.businessUnitId ?? ""}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white text-slate-900 focus:ring-2 focus:ring-brand-500 focus:outline-none"
              >
                <option value="">-- Pilih Unit Bisnis --</option>
                {businessUnits.map((bu) => (
                  <option key={bu.id} value={bu.id}>
                    {bu.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Eselon *</label>
              <select
                name="echelonId"
                required
                defaultValue={editingMember?.echelonId ?? echelons[0]?.id ?? ""}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white text-slate-900 focus:ring-2 focus:ring-brand-500 focus:outline-none"
              >
                {echelons.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Jabatan *</label>
              <input
                name="position"
                required
                defaultValue={editingMember?.position ?? ""}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm text-slate-900 focus:ring-2 focus:ring-brand-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Email *</label>
              <input
                name="email"
                type="email"
                required
                defaultValue={editingMember?.email ?? ""}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm text-slate-900 focus:ring-2 focus:ring-brand-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Nama Bank *</label>
              <input
                name="bankName"
                required
                defaultValue={editingMember?.bankName ?? "BCA"}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm text-slate-900 focus:ring-2 focus:ring-brand-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                No. Rekening *
              </label>
              <input
                name="bankAccountNumber"
                required
                defaultValue={editingMember?.bankAccountNumber ?? ""}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm text-slate-900 focus:ring-2 focus:ring-brand-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Gaji Bersih Bulanan (Rp) *
              </label>
              <input
                name="monthlySalary"
                type="number"
                min={0}
                step={100000}
                required
                defaultValue={editingMember?.monthlySalary ?? 8_000_000}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm text-slate-900 focus:ring-2 focus:ring-brand-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Status Anggota *
              </label>
              <select
                name="status"
                defaultValue={editingMember?.status ?? "AKTIF"}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white text-slate-900 focus:ring-2 focus:ring-brand-500 focus:outline-none"
              >
                <option value="AKTIF">Aktif</option>
                <option value="TIDAK_AKTIF">Tidak Aktif</option>
                <option value="DITANGGUHKAN">Ditangguhkan</option>
              </select>
            </div>

            <div className="sm:col-span-2 space-y-2 pt-1">
              <label className="flex items-start gap-2.5 p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  name="isRelatedParty"
                  defaultChecked={editingMember?.isRelatedParty ?? false}
                  className="w-4 h-4 mt-0.5 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
                />
                <span>
                  <strong>Pengurus / Pengawas / Pengelola KSP (Pihak Terkait)</strong> - Sesuai
                  Pasal 42 Permenkop UKM No. 8/2023, batas maksimum pemberian pinjaman (BMPP)
                  dibatasi maksimal 10% dari Modal Sendiri KSP.
                </span>
              </label>

              <label className="flex items-start gap-2.5 p-3 rounded-lg bg-brand-50/60 border border-brand-200 text-xs text-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  name="pdpConsent"
                  defaultChecked={Boolean(editingMember?.pdpConsentAt ?? true)}
                  required={!editingMember}
                  className="w-4 h-4 mt-0.5 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
                />
                <span>
                  <strong>Persetujuan Pelindungan Data Pribadi (UU No. 27 Tahun 2022) *</strong> -
                  Anggota telah memberikan persetujuan eksplisit atas pemrosesan NIK, data gaji, dan
                  rekening bank untuk layanan tertutup (closed-loop) KSP.
                </span>
              </label>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-4 border-t border-slate-100">
            <button
              type="button"
              onClick={() => {
                setIsFormOpen(false);
                setEditingMember(null);
              }}
              className="px-4 py-2 rounded-lg border border-slate-200 text-sm font-medium text-slate-600 hover:bg-slate-50"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={isPending}
              className="px-4 py-2 rounded-lg bg-brand-600 text-white text-sm font-semibold hover:bg-brand-700 disabled:opacity-60"
            >
              {isPending ? "Menyimpan..." : "Simpan"}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
