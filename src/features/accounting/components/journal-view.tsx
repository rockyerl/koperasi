"use client";

import React, { useDeferredValue, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Badge, Modal } from "@/shared";
import { formatCurrency, formatShortDate } from "@/lib/utils";
import type { JournalEntryWithLines } from "../service";
import type { ChartOfAccount } from "@/db/schema";
import { createManualJournalAction, syncKspJournalsAction } from "../actions";
import {
  Search,
  RefreshCw,
  Plus,
  Download,
  Calendar,
  CheckCircle2,
  AlertCircle,
} from "lucide-react";

interface JournalViewProps {
  journals: JournalEntryWithLines[];
  coas: ChartOfAccount[];
  canManage: boolean;
}

const QUICK_TEMPLATES = [
  {
    label: "-- Pilih Template Cepat (Opsional) --",
    description: "",
    debitCode: "",
    creditCode: "",
  },
  {
    label: "Biaya Administrasi Bank Bulanan",
    description: "Penyesuaian potongan biaya administrasi rekening bank koperasi",
    debitCode: "5210-05",
    creditCode: "1110-02",
  },
  {
    label: "Pendapatan Jasa Giro Bank",
    description: "Pencatatan pendapatan bunga/jasa giro rekening bank koperasi",
    debitCode: "1110-02",
    creditCode: "4130-01",
  },
  {
    label: "Akrual Beban Bunga Simpanan",
    description: "Penyesuaian akrual beban bunga simpanan anggota akhir bulan",
    debitCode: "5110-01",
    creditCode: "2130-01",
  },
  {
    label: "Transfer Kas Tunai ke Bank Operasional",
    description: "Setoran uang kas tunai koperasi ke rekening bank operasional",
    debitCode: "1110-02",
    creditCode: "1110-01",
  },
];

export function JournalView({ journals, coas, canManage }: JournalViewProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [search, setSearch] = useState("");
  const [sourceFilter, setSourceFilter] = useState("ALL");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [isManualOpen, setIsManualOpen] = useState(false);
  const [entryDate, setEntryDate] = useState(new Date().toISOString().slice(0, 10));
  const [description, setDescription] = useState("");
  const [lines, setLines] = useState<Array<{ accountCode: string; debit: number; credit: number }>>(
    [
      { accountCode: coas[0]?.code ?? "", debit: 0, credit: 0 },
      { accountCode: coas[1]?.code ?? coas[0]?.code ?? "", debit: 0, credit: 0 },
    ]
  );
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; message: string } | null>(
    null
  );

  const deferredSearch = useDeferredValue(search);

  const filtered = useMemo(() => {
    const q = deferredSearch.trim().toLowerCase();
    return journals.filter((j) => {
      const matchesSearch =
        !q ||
        j.journalNumber.toLowerCase().includes(q) ||
        j.description.toLowerCase().includes(q) ||
        j.lines.some(
          (l) => l.accountCode.toLowerCase().includes(q) || l.accountName.toLowerCase().includes(q)
        );
      const matchesSource =
        sourceFilter === "ALL" ||
        (sourceFilter === "AUTO" && j.sourceType.startsWith("AUTO_")) ||
        j.sourceType === sourceFilter;
      const matchesStart = !startDate || j.entryDate >= startDate;
      const matchesEnd = !endDate || j.entryDate <= endDate;
      return matchesSearch && matchesSource && matchesStart && matchesEnd;
    });
  }, [journals, deferredSearch, sourceFilter, startDate, endDate]);

  const grandTotal = useMemo(() => filtered.reduce((acc, j) => acc + j.totalDebit, 0), [filtered]);

  const manualTotalDebit = lines.reduce((s, l) => s + Number(l.debit || 0), 0);
  const manualTotalCredit = lines.reduce((s, l) => s + Number(l.credit || 0), 0);
  const isManualBalanced = manualTotalDebit > 0 && manualTotalDebit === manualTotalCredit;

  const handleApplyTemplate = (idx: number) => {
    const tpl = QUICK_TEMPLATES[idx];
    if (!tpl || !tpl.debitCode) return;
    setDescription(tpl.description);
    setLines([
      { accountCode: tpl.debitCode, debit: 100000, credit: 0 },
      { accountCode: tpl.creditCode, debit: 0, credit: 100000 },
    ]);
  };

  const handleSyncKsp = () => {
    startTransition(async () => {
      const res = await syncKspJournalsAction();
      if (res.success) {
        setFeedback({ type: "success", message: res.message ?? "Sinkronisasi selesai." });
        router.refresh();
      } else {
        setFeedback({ type: "error", message: res.error ?? "Gagal sinkronisasi." });
      }
    });
  };

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    startTransition(async () => {
      const res = await createManualJournalAction({
        entryDate,
        description,
        lines,
      });
      if (res.success) {
        setIsManualOpen(false);
        setDescription("");
        setFeedback({ type: "success", message: res.message ?? "Jurnal disimpan." });
        router.refresh();
      } else {
        setFeedback({ type: "error", message: res.error ?? "Gagal menyimpan jurnal." });
      }
    });
  };

  const handleExportCsv = () => {
    const header = [
      "No Jurnal",
      "Tanggal",
      "Sumber",
      "Deskripsi",
      "Kode Akun",
      "Nama Akun",
      "Debit",
      "Kredit",
    ];
    const rows: string[] = [];
    for (const j of filtered) {
      for (const l of j.lines) {
        rows.push(
          [
            j.journalNumber,
            j.entryDate,
            j.sourceType,
            j.description,
            l.accountCode,
            l.accountName,
            String(l.debit),
            String(l.credit),
          ]
            .map((v) => `"${v.replaceAll('"', '""')}"`)
            .join(",")
        );
      }
    }
    const blob = new Blob([[header.join(","), ...rows].join("\n")], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `jurnal-umum-ksp-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const renderSourceBadge = (sourceType: string) => {
    if (sourceType.startsWith("AUTO_")) {
      return <Badge variant="gold">Otomatis KSP</Badge>;
    }
    if (sourceType === "CASH_IN" || sourceType === "CASH_OUT") {
      return <Badge variant="success">Kas Operasional</Badge>;
    }
    if (sourceType === "ACCRUAL_SAVINGS_INTEREST") {
      return <Badge variant="warning">Akrual Otomatis</Badge>;
    }
    return <Badge variant="default">Penyesuaian</Badge>;
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-brand-600">
            Akuntansi / Jurnal Umum
          </p>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight">Daftar Jurnal Umum</h2>
          <p className="text-sm text-slate-500">
            Jurnal terbentuk otomatis dari Simpanan, Pinjaman, Cicilan, Pelunasan &amp; Kas
            Operasional.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {canManage && (
            <>
              <button
                type="button"
                disabled={isPending}
                onClick={handleSyncKsp}
                className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-white border border-slate-300 text-slate-700 text-sm font-semibold hover:bg-slate-50"
              >
                <RefreshCw
                  className={`w-4 h-4 text-brand-600 ${isPending ? "animate-spin" : ""}`}
                />
                <span>Sinkronkan Transaksi KSP</span>
              </button>
              <button
                type="button"
                onClick={() => setIsManualOpen(true)}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-brand-600 text-white text-sm font-semibold hover:bg-brand-700 shadow-sm"
              >
                <Plus className="w-4 h-4" />
                <span>Jurnal Penyesuaian</span>
              </button>
            </>
          )}
          <button
            type="button"
            disabled={filtered.length === 0}
            onClick={handleExportCsv}
            className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-700 text-sm font-semibold hover:bg-slate-50 disabled:opacity-50"
          >
            <Download className="w-4 h-4" />
            <span>Export CSV</span>
          </button>
        </div>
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

      {/* Filter Bar */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex flex-col xl:flex-row items-center gap-3">
        <div className="relative flex-1 w-full">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Cari nomor jurnal, keterangan, atau nama akun..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-10 pr-4 py-2 rounded-lg border border-slate-200 text-sm text-slate-800"
          />
        </div>

        <select
          value={sourceFilter}
          onChange={(e) => setSourceFilter(e.target.value)}
          className="w-full xl:w-48 py-2 px-3 rounded-lg border border-slate-200 text-sm bg-white text-slate-800"
        >
          <option value="ALL">Semua Sumber</option>
          <option value="AUTO">Otomatis Simpan Pinjam</option>
          <option value="CASH_OUT">Kas Keluar</option>
          <option value="CASH_IN">Kas Masuk</option>
          <option value="MANUAL_ADJUSTMENT">Penyesuaian Manual</option>
        </select>

        <div className="flex flex-wrap items-center gap-2 w-full xl:w-auto">
          <span className="text-xs font-semibold text-slate-500 flex items-center gap-1">
            <Calendar className="w-3.5 h-3.5" />
            Periode:
          </span>
          <input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="py-2 px-3 rounded-lg border border-slate-200 text-sm bg-white text-slate-800"
          />
          <span className="text-xs text-slate-400">s/d</span>
          <input
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className="py-2 px-3 rounded-lg border border-slate-200 text-sm bg-white text-slate-800"
          />
        </div>
      </div>

      {/* Journal Cards (Matches Figma Journal Report: Header + Account Lines + Total + Grand Total) */}
      <div className="space-y-4">
        {filtered.length === 0 ? (
          <div className="bg-white rounded-xl border border-slate-200 p-10 text-center text-slate-400 text-sm">
            Belum ada jurnal pada periode ini. Klik <strong>Sinkronkan Transaksi KSP</strong> untuk
            menarik jurnal otomatis.
          </div>
        ) : (
          filtered.map((j) => (
            <div
              key={j.id}
              className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden"
            >
              <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-3">
                  <span className="font-mono text-xs font-bold text-brand-700">
                    {j.journalNumber}
                  </span>
                  <span className="text-sm font-semibold text-slate-900">{j.description}</span>
                </div>
                <div className="flex items-center gap-2.5">
                  {renderSourceBadge(j.sourceType)}
                  <span className="text-xs text-slate-500">{formatShortDate(j.entryDate)}</span>
                </div>
              </div>

              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-100 text-[11px] font-semibold text-slate-400 uppercase">
                    <th className="py-2 px-5">Akun COA</th>
                    <th className="py-2 px-5">Memo</th>
                    <th className="py-2 px-5 text-right w-40">Debit</th>
                    <th className="py-2 px-5 text-right w-40">Kredit</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-50">
                  {j.lines.map((l) => (
                    <tr key={l.id}>
                      <td className="py-2.5 px-5 font-medium text-slate-800">
                        <span className="font-mono text-xs text-slate-500 mr-2">
                          {l.accountCode}
                        </span>
                        {l.accountName}
                      </td>
                      <td className="py-2.5 px-5 text-xs text-slate-500">{l.memo ?? "-"}</td>
                      <td className="py-2.5 px-5 text-right font-medium text-slate-900">
                        {l.debit > 0 ? formatCurrency(l.debit) : "-"}
                      </td>
                      <td className="py-2.5 px-5 text-right font-medium text-slate-900">
                        {l.credit > 0 ? formatCurrency(l.credit) : "-"}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="bg-slate-50/60 border-t border-slate-100 text-xs font-bold text-slate-900">
                    <td colSpan={2} className="py-2.5 px-5 text-right uppercase text-slate-500">
                      Total Jurnal
                    </td>
                    <td className="py-2.5 px-5 text-right">{formatCurrency(j.totalDebit)}</td>
                    <td className="py-2.5 px-5 text-right">{formatCurrency(j.totalCredit)}</td>
                  </tr>
                </tfoot>
              </table>
            </div>
          ))
        )}
      </div>

      {/* Grand Total Bar */}
      <div className="bg-sundawa-navy text-white rounded-xl p-4 flex items-center justify-between text-sm font-bold">
        <span>Grand Total ({filtered.length} Jurnal)</span>
        <span>
          Debit {formatCurrency(grandTotal)} · Kredit {formatCurrency(grandTotal)}
        </span>
      </div>

      {/* Modal: Jurnal Penyesuaian dengan Template Cepat */}
      <Modal
        isOpen={isManualOpen}
        onClose={() => setIsManualOpen(false)}
        title="Tambah Jurnal Penyesuaian"
        description="Gunakan Template Cepat agar tidak perlu memilih akun dari nol."
        maxWidth="2xl"
      >
        <form onSubmit={handleManualSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-brand-700 mb-1">
              Isi Otomatis dari Template Cepat
            </label>
            <select
              onChange={(e) => handleApplyTemplate(Number(e.target.value))}
              className="w-full px-3 py-2 rounded-lg border border-brand-200 bg-brand-50/50 text-sm text-slate-900"
            >
              {QUICK_TEMPLATES.map((t, idx) => (
                <option key={t.label} value={idx}>
                  {t.label}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Tanggal *</label>
              <input
                type="date"
                required
                value={entryDate}
                onChange={(e) => setEntryDate(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Deskripsi Jurnal *
              </label>
              <input
                required
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Contoh: Penyesuaian penyusutan peralatan kantor"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
              />
            </div>
          </div>

          <div className="space-y-2">
            {lines.map((line, idx) => (
              <div key={idx} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                <div className="sm:col-span-6">
                  <select
                    value={line.accountCode}
                    onChange={(e) => {
                      const val = e.target.value;
                      setLines((prev) =>
                        prev.map((item, i) => (i === idx ? { ...item, accountCode: val } : item))
                      );
                    }}
                    className="w-full px-2.5 py-2 rounded-lg border border-slate-300 text-xs bg-white"
                  >
                    {coas.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.code} - {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="sm:col-span-3">
                  <input
                    type="number"
                    min={0}
                    placeholder="Debit"
                    value={line.debit}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      setLines((prev) =>
                        prev.map((item, i) =>
                          i === idx
                            ? { ...item, debit: val, credit: val > 0 ? 0 : item.credit }
                            : item
                        )
                      );
                    }}
                    className="w-full px-2.5 py-2 rounded-lg border border-slate-300 text-xs"
                  />
                </div>
                <div className="sm:col-span-3">
                  <input
                    type="number"
                    min={0}
                    placeholder="Kredit"
                    value={line.credit}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      setLines((prev) =>
                        prev.map((item, i) =>
                          i === idx
                            ? { ...item, credit: val, debit: val > 0 ? 0 : item.debit }
                            : item
                        )
                      );
                    }}
                    className="w-full px-2.5 py-2 rounded-lg border border-slate-300 text-xs"
                  />
                </div>
              </div>
            ))}

            <button
              type="button"
              onClick={() =>
                setLines((prev) => [
                  ...prev,
                  { accountCode: coas[0]?.code ?? "", debit: 0, credit: 0 },
                ])
              }
              className="text-xs font-semibold text-brand-600 hover:underline"
            >
              + Tambah Baris Akun
            </button>
          </div>

          <div
            className={`p-3 rounded-lg border text-xs flex items-center justify-between font-semibold ${
              isManualBalanced
                ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                : "bg-amber-50 border-amber-200 text-amber-800"
            }`}
          >
            <span>
              Total Debit: {formatCurrency(manualTotalDebit)} · Total Kredit:{" "}
              {formatCurrency(manualTotalCredit)}
            </span>
            <span>
              {isManualBalanced
                ? "Seimbang (Siap Posting)"
                : `Selisih: ${formatCurrency(Math.abs(manualTotalDebit - manualTotalCredit))}`}
            </span>
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setIsManualOpen(false)}
              className="px-4 py-2 rounded-lg border border-slate-200 text-sm font-medium text-slate-600"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={!isManualBalanced || isPending}
              className="px-4 py-2 rounded-lg bg-brand-600 text-white text-sm font-semibold hover:bg-brand-700 disabled:opacity-50"
            >
              {isPending ? "Memposting..." : "Posting Jurnal"}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
