"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { Badge } from "@/shared";
import { formatCurrency } from "@/lib/utils";
import type { SessionPayload } from "@/lib/auth/session";
import type { KspDashboardMetrics } from "../service";
import {
  Users,
  UserX,
  UserMinus,
  Activity,
  ArrowRight,
  Calendar,
  Building2,
  ClipboardCheck,
  Wallet,
  Landmark,
} from "lucide-react";

type MetricTab = "Simpanan" | "Pinjaman" | "Bunga" | "Cicilan" | "Pajak" | "Anggota";

const METRIC_TABS: MetricTab[] = ["Simpanan", "Pinjaman", "Bunga", "Cicilan", "Pajak", "Anggota"];

const MONTH_OPTIONS = [
  "Semua Bulan (2026)",
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "Mei",
  "Jun",
  "Jul",
  "Ags",
  "Sep",
  "Okt",
  "Nov",
  "Des",
];

interface DashboardOverviewProps {
  session: SessionPayload;
  metrics: KspDashboardMetrics;
}

export function DashboardOverview({ session, metrics }: DashboardOverviewProps) {
  const [activeTab, setActiveTab] = useState<MetricTab>("Simpanan");
  const [selectedMonth, setSelectedMonth] = useState<string>("Semua Bulan (2026)");

  const filteredSeries = useMemo(() => {
    if (selectedMonth === "Semua Bulan (2026)") return metrics.monthlySeries;
    return metrics.monthlySeries.filter((p) => p.month === selectedMonth);
  }, [metrics.monthlySeries, selectedMonth]);

  const totalSavingsInterestYear = useMemo(
    () => filteredSeries.reduce((sum, p) => sum + p.savingsInterest, 0),
    [filteredSeries]
  );

  const totalLoanInterestYear = useMemo(
    () => filteredSeries.reduce((sum, p) => sum + p.loanInterest, 0),
    [filteredSeries]
  );

  const maxSavingsInt = Math.max(...metrics.monthlySeries.map((p) => p.savingsInterest), 1);
  const maxLoanInt = Math.max(...metrics.monthlySeries.map((p) => p.loanInterest), 1);

  const safeTotalMembers = Math.max(metrics.totalMembers, 1);
  const activePct = Math.round((metrics.activeMembers / safeTotalMembers) * 100);
  const inactivePct = Math.round((metrics.inactiveMembers / safeTotalMembers) * 100);
  const suspendedPct = Math.round((metrics.suspendedMembers / safeTotalMembers) * 100);

  const tabHighlight = useMemo(() => {
    switch (activeTab) {
      case "Simpanan":
        return {
          title: "Ringkasan Simpanan Terkonfirmasi",
          value: formatCurrency(metrics.totalSavingsConfirmed),
          note: `${metrics.totalSavingsPending} setoran menunggu verifikasi potongan gaji atau transfer`,
          href: "/dashboard/simpanan/pokok",
          cta: "Verifikasi Simpanan",
        };
      case "Pinjaman":
        return {
          title: "Sisa Pokok Pinjaman Aktif",
          value: formatCurrency(metrics.totalLoansActivePrincipal),
          note: `${metrics.pendingLoanApprovals} pengajuan atau pencairan menunggu tindak lanjut`,
          href: "/dashboard/pinjaman",
          cta: "Buka Monitor Pinjaman",
        };
      case "Bunga":
        return {
          title: "Total Proyeksi Bunga Pinjaman Aktif",
          value: formatCurrency(metrics.totalLoansInterest),
          note: `Dihitung dari akad pinjaman aktif pada ${metrics.cooperativeName}`,
          href: "/dashboard/settings/bunga-pinjaman",
          cta: "Atur Suku Bunga",
        };
      case "Cicilan":
        return {
          title: "Pembayaran Cicilan Terkonfirmasi",
          value: formatCurrency(metrics.totalInstallmentsConfirmed),
          note: "Akumulasi cicilan reguler payroll dan metode tunda bayar terverifikasi",
          href: "/dashboard/pinjaman/cicilan",
          cta: "Konfirmasi Cicilan",
        };
      case "Pajak":
        return {
          title: "Estimasi PPh Final Bunga Simpanan (10%)",
          value: formatCurrency(metrics.estimatedTaxAmount),
          note: "Kalkulasi indikatif atas estimasi bunga simpanan tahunan anggota",
          href: "/dashboard/akuntansi/ap-simpanan",
          cta: "Buka AP Simpanan",
        };
      case "Anggota":
        return {
          title: "Total Anggota Koperasi Terdaftar",
          value: `${metrics.totalMembers} Anggota`,
          note: `${metrics.activeMembers} aktif, ${metrics.inactiveMembers} tidak aktif, ${metrics.suspendedMembers} ditangguhkan`,
          href: "/dashboard/master/anggota",
          cta: "Kelola Data Anggota",
        };
    }
  }, [activeTab, metrics]);

  const linePoints = metrics.monthlySeries
    .map((p, i) => {
      const x = 32 + (i * 520) / Math.max(metrics.monthlySeries.length - 1, 1);
      const y = 150 - (p.savingsInterest / maxSavingsInt) * 120;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");

  return (
    <div className="space-y-6">
      {/* Executive Header Strip (Sundawa Navy + Gold Signature) */}
      <section className="rounded-xl bg-sundawa-navy p-5 sm:p-6 text-white shadow-sm border border-sundawa-navy-light">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs font-semibold text-sundawa-gold">
              <Building2 className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>
                {metrics.cooperativeName} ({metrics.cooperativeCode})
              </span>
            </div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-white">
              Ikhtisar Operasional, {session.name}
            </h1>
            <p className="text-slate-300 text-sm max-w-2xl">
              Ringkasan antrean persetujuan harian, posisi simpanan terkonfirmasi, serta portofolio
              piutang pinjaman anggota.
            </p>
          </div>
          <div className="p-3.5 rounded-lg bg-sundawa-navy-light border border-sundawa-gold/30 shrink-0">
            <span className="text-[11px] text-slate-300 block font-medium">Peran Sesi Aktif</span>
            <div className="flex items-center gap-2 mt-1">
              <span className="font-bold text-white text-sm">{session.roleName}</span>
              <Badge variant="gold">{session.roleCode}</Badge>
            </div>
          </div>
        </div>
      </section>

      {/* Primary Decision First: Antrean Persetujuan Harian */}
      <section aria-label="Antrean persetujuan yang membutuhkan keputusan">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <Link
            href="/dashboard/approval/pinjaman"
            className="bg-white rounded-xl p-4 sm:p-5 border border-sundawa-border shadow-sm hover:border-brand-600 transition-colors flex items-center justify-between group"
          >
            <div className="flex items-center gap-3.5">
              <div className="w-11 h-11 rounded-lg bg-amber-50 text-amber-700 border border-amber-200 flex items-center justify-center shrink-0">
                <ClipboardCheck className="w-5 h-5" aria-hidden="true" />
              </div>
              <div>
                <p className="text-sm font-bold text-sundawa-text">Persetujuan Pinjaman</p>
                <p className="text-xs text-sundawa-muted mt-0.5 tabular-nums">
                  {metrics.pendingLoanApprovals} pengajuan menunggu review atau bukti cair
                </p>
              </div>
            </div>
            <ArrowRight
              aria-hidden="true"
              className="w-4 h-4 text-sundawa-muted group-hover:text-brand-600 shrink-0 transition-colors"
            />
          </Link>

          <Link
            href="/dashboard/approval/penarikan"
            className="bg-white rounded-xl p-4 sm:p-5 border border-sundawa-border shadow-sm hover:border-brand-600 transition-colors flex items-center justify-between group"
          >
            <div className="flex items-center gap-3.5">
              <div className="w-11 h-11 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 flex items-center justify-center shrink-0">
                <Wallet className="w-5 h-5" aria-hidden="true" />
              </div>
              <div>
                <p className="text-sm font-bold text-sundawa-text">Pencairan Simpanan</p>
                <p className="text-xs text-sundawa-muted mt-0.5 tabular-nums">
                  {metrics.pendingWithdrawals} pengajuan penarikan menunggu transfer bank
                </p>
              </div>
            </div>
            <ArrowRight
              aria-hidden="true"
              className="w-4 h-4 text-sundawa-muted group-hover:text-brand-600 shrink-0 transition-colors"
            />
          </Link>

          <Link
            href="/dashboard/approval/pelunasan"
            className="bg-white rounded-xl p-4 sm:p-5 border border-sundawa-border shadow-sm hover:border-brand-600 transition-colors flex items-center justify-between group"
          >
            <div className="flex items-center gap-3.5">
              <div className="w-11 h-11 rounded-lg bg-brand-50 text-brand-700 border border-brand-200 flex items-center justify-center shrink-0">
                <Landmark className="w-5 h-5" aria-hidden="true" />
              </div>
              <div>
                <p className="text-sm font-bold text-sundawa-text">Pelunasan Dipercepat</p>
                <p className="text-xs text-sundawa-muted mt-0.5 tabular-nums">
                  {metrics.pendingSettlements} kalkulasi sisa pokok menunggu persetujuan
                </p>
              </div>
            </div>
            <ArrowRight
              aria-hidden="true"
              className="w-4 h-4 text-sundawa-muted group-hover:text-brand-600 shrink-0 transition-colors"
            />
          </Link>
        </div>
      </section>

      {/* Portfolio Focus Selector + Period Filter */}
      <div className="bg-white rounded-xl border border-sundawa-border shadow-sm p-4 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div
            className="flex flex-wrap items-center gap-1.5"
            role="tablist"
            aria-label="Pilih fokus portofolio KSP"
          >
            {METRIC_TABS.map((tab) => (
              <button
                key={tab}
                type="button"
                role="tab"
                aria-selected={activeTab === tab}
                onClick={() => setActiveTab(tab)}
                className={`min-h-10 px-3.5 py-2 rounded-lg text-sm font-semibold transition-colors ${
                  activeTab === tab
                    ? "bg-brand-600 text-white shadow-sm"
                    : "text-sundawa-muted hover:text-sundawa-text hover:bg-sundawa-bg"
                }`}
              >
                {tab}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <Calendar className="w-4 h-4 text-sundawa-muted shrink-0" aria-hidden="true" />
            <label htmlFor="dashboard-month-filter" className="sr-only">
              Filter Bulan Grafik
            </label>
            <select
              id="dashboard-month-filter"
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              className="min-h-10 py-2 px-3 rounded-lg border border-sundawa-border text-sm text-sundawa-text bg-white"
            >
              {MONTH_OPTIONS.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Selected Focus Detail */}
        <div className="bg-brand-50/70 border border-brand-200 rounded-lg p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold text-brand-700">
              {activeTab}: {tabHighlight.title}
            </p>
            <div className="flex flex-wrap items-baseline gap-3 mt-1">
              <span className="text-2xl font-bold text-sundawa-text tabular-nums">
                {tabHighlight.value}
              </span>
              <span className="text-xs text-sundawa-muted">{tabHighlight.note}</span>
            </div>
          </div>
          <Link
            href={tabHighlight.href}
            className="min-h-10 inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-brand-600 text-white text-xs font-semibold hover:bg-brand-700 transition-colors shrink-0"
          >
            <span>{tabHighlight.cta}</span>
            <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
          </Link>
        </div>
      </div>

      {/* 4 Verified Membership & Transaction Volume Cards (Zero Invented Deltas - R-17) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-xl p-5 border border-sundawa-border shadow-sm">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-sundawa-muted">Anggota Aktif</p>
            <div className="w-9 h-9 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center">
              <Users className="w-4 h-4" aria-hidden="true" />
            </div>
          </div>
          <p className="text-2xl font-bold text-sundawa-text mt-2 tabular-nums">
            {metrics.activeMembers}
          </p>
          <p className="text-xs text-sundawa-muted mt-1.5 tabular-nums">
            {activePct}% dari {metrics.totalMembers} anggota terdaftar
          </p>
        </div>

        <div className="bg-white rounded-xl p-5 border border-sundawa-border shadow-sm">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-sundawa-muted">Anggota Tidak Aktif</p>
            <div className="w-9 h-9 rounded-lg bg-sundawa-bg text-sundawa-muted flex items-center justify-center">
              <UserX className="w-4 h-4" aria-hidden="true" />
            </div>
          </div>
          <p className="text-2xl font-bold text-sundawa-text mt-2 tabular-nums">
            {metrics.inactiveMembers}
          </p>
          <p className="text-xs text-sundawa-muted mt-1.5 tabular-nums">
            {inactivePct}% dari total keanggotaan
          </p>
        </div>

        <div className="bg-white rounded-xl p-5 border border-sundawa-border shadow-sm">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-sundawa-muted">Anggota Ditangguhkan</p>
            <div className="w-9 h-9 rounded-lg bg-rose-50 text-rose-700 flex items-center justify-center">
              <UserMinus className="w-4 h-4" aria-hidden="true" />
            </div>
          </div>
          <p className="text-2xl font-bold text-sundawa-text mt-2 tabular-nums">
            {metrics.suspendedMembers}
          </p>
          <p className="text-xs text-sundawa-muted mt-1.5 tabular-nums">
            {suspendedPct}% membutuhkan evaluasi pengurus
          </p>
        </div>

        <div className="bg-white rounded-xl p-5 border border-sundawa-border shadow-sm">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-sundawa-muted">Total Rekaman Transaksi</p>
            <div className="w-9 h-9 rounded-lg bg-brand-50 text-brand-700 flex items-center justify-center">
              <Activity className="w-4 h-4" aria-hidden="true" />
            </div>
          </div>
          <p className="text-2xl font-bold text-sundawa-text mt-2 tabular-nums">
            {metrics.totalTransactions}
          </p>
          <p className="text-xs text-sundawa-muted mt-1.5">
            Simpanan, pinjaman, cicilan, dan penarikan
          </p>
        </div>
      </div>

      {/* 2 Question-Driven Interest Charts (antislop-ui: Charts Answer a Explicit Question) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-xl p-5 sm:p-6 border border-sundawa-border shadow-sm space-y-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-sundawa-text">
                Proyeksi Beban Bunga Simpanan Bulanan (2026)
              </h2>
              <p className="text-2xl font-bold text-sundawa-text mt-1 tabular-nums">
                {formatCurrency(totalSavingsInterestYear)}
              </p>
            </div>
            <Badge variant="default">{metrics.cooperativeCode}</Badge>
          </div>

          <div className="w-full overflow-x-auto">
            <svg
              viewBox="0 0 580 185"
              className="w-full h-48"
              role="img"
              aria-label="Grafik tren proyeksi beban bunga simpanan bulanan koperasi tahun 2026"
            >
              {[30, 70, 110, 150].map((y) => (
                <line
                  key={y}
                  x1="24"
                  y1={y}
                  x2="560"
                  y2={y}
                  stroke="#dfe6ef"
                  strokeDasharray="4 4"
                />
              ))}
              <polyline
                fill="none"
                stroke="#0056aa"
                strokeWidth="3"
                strokeLinejoin="round"
                strokeLinecap="round"
                points={linePoints}
              />
              {metrics.monthlySeries.map((p, i) => {
                const x = 32 + (i * 520) / Math.max(metrics.monthlySeries.length - 1, 1);
                const y = 150 - (p.savingsInterest / maxSavingsInt) * 120;
                const isSelected = selectedMonth === p.month;
                return (
                  <g key={p.month}>
                    <circle
                      cx={x}
                      cy={y}
                      r={isSelected ? 6 : 3.5}
                      fill={isSelected ? "#0e1e30" : "#ffffff"}
                      stroke="#0056aa"
                      strokeWidth="2.5"
                    />
                    <text
                      x={x}
                      y="174"
                      textAnchor="middle"
                      className="fill-sundawa-muted text-[10px] font-medium"
                    >
                      {p.month}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        </div>

        <div className="bg-white rounded-xl p-5 sm:p-6 border border-sundawa-border shadow-sm space-y-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-sundawa-text">
                Proyeksi Pendapatan Bunga Pinjaman Bulanan (2026)
              </h2>
              <p className="text-2xl font-bold text-sundawa-text mt-1 tabular-nums">
                {formatCurrency(totalLoanInterestYear)}
              </p>
            </div>
            <Badge variant="gold">{metrics.cooperativeCode}</Badge>
          </div>

          <div
            role="img"
            aria-label="Diagram batang proyeksi pendapatan bunga pinjaman bulanan tahun 2026"
            className="h-48 flex items-end justify-between gap-2 pt-4"
          >
            {metrics.monthlySeries.map((p) => {
              const totalPct = Math.max(12, Math.round((p.loanInterest / maxLoanInt) * 100));
              const isSelected = selectedMonth === p.month;
              return (
                <div key={p.month} className="flex-1 flex flex-col items-center gap-1.5 h-full">
                  <div className="w-full flex-1 flex flex-col justify-end">
                    <div
                      title={`${p.month}: ${formatCurrency(p.loanInterest)}`}
                      style={{ height: `${totalPct}%` }}
                      className={`w-full rounded-t-md overflow-hidden flex flex-col justify-end ${
                        isSelected ? "ring-2 ring-sundawa-navy ring-offset-1" : ""
                      }`}
                    >
                      <div className="h-1/3 bg-sundawa-gold" />
                      <div className="h-2/3 bg-brand-600" />
                    </div>
                  </div>
                  <span className="text-[10px] font-medium text-sundawa-muted">{p.month}</span>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
