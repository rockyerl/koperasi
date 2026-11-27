"use server";

import { randomUUID } from "crypto";
import { revalidatePath } from "next/cache";
import { eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { accountingPeriods, cashBankAccounts, chartOfAccounts } from "@/db/schema";
import { requirePermission } from "@/lib/auth/context";
import { logAudit } from "@/lib/audit";
import { cashBankAccountSchema, coaSchema, manualJournalSchema, quickCashTxSchema } from "./dto";
import {
  insertBalancedJournalEntry,
  resolveKspCoaMap,
  syncAllKspTransactionsToJournal,
} from "./auto-journal";
import { getApSimpananSummary } from "./service";

export interface AccountingActionResult {
  success: boolean;
  message?: string;
  error?: string;
}

function revalidateAllAccountingPaths() {
  revalidatePath("/dashboard/akuntansi/kas-bank");
  revalidatePath("/dashboard/akuntansi/ar-pinjaman");
  revalidatePath("/dashboard/akuntansi/ap-simpanan");
  revalidatePath("/dashboard/akuntansi/jurnal");
  revalidatePath("/dashboard/akuntansi/buku-besar");
  revalidatePath("/dashboard/akuntansi/coa");
  revalidatePath("/dashboard/akuntansi/neraca-saldo");
  revalidatePath("/dashboard/akuntansi/laba-rugi");
  revalidatePath("/dashboard/akuntansi/neraca");
}

async function isPeriodLocked(entryDate: string): Promise<boolean> {
  const periodMonth = entryDate.slice(0, 7);
  const [period] = await db
    .select()
    .from(accountingPeriods)
    .where(eq(accountingPeriods.periodMonth, periodMonth))
    .limit(1);
  return Boolean(period?.isClosed);
}

// ---------------------------------------------------------------------------
// 1. Master COA CRUD
// ---------------------------------------------------------------------------
export async function upsertCoaAction(formData: FormData): Promise<AccountingActionResult> {
  const session = await requirePermission("accounting.manage");
  const parsed = coaSchema.safeParse({
    id: formData.get("id")?.toString() || undefined,
    code: formData.get("code")?.toString() ?? "",
    name: formData.get("name")?.toString() ?? "",
    accountType: formData.get("accountType")?.toString() ?? "ASET",
    normalBalance: formData.get("normalBalance")?.toString() ?? "DEBIT",
    openingBalance: formData.get("openingBalance")?.toString() ?? "0",
    isActive: formData.get("isActive") === "true" || formData.get("isActive") === "on",
  });
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message ?? "Data COA tidak valid" };
  }

  const now = new Date();
  const data = parsed.data;
  try {
    if (data.id) {
      await db
        .update(chartOfAccounts)
        .set({
          code: data.code,
          name: data.name,
          accountType: data.accountType,
          normalBalance: data.normalBalance,
          openingBalance: data.openingBalance,
          isActive: data.isActive,
          updatedAt: now,
        })
        .where(eq(chartOfAccounts.id, data.id));
    } else {
      await db.insert(chartOfAccounts).values({
        id: `coa-${randomUUID().slice(0, 8)}`,
        code: data.code,
        name: data.name,
        accountType: data.accountType,
        normalBalance: data.normalBalance,
        openingBalance: data.openingBalance,
        isSystem: false,
        isActive: data.isActive,
        createdAt: now,
        updatedAt: now,
      });
    }

    await logAudit({
      actorId: session.userId,
      actorEmail: session.email,
      action: data.id ? "COA_UPDATED" : "COA_CREATED",
      resource: "chart_of_accounts",
      details: { code: data.code, name: data.name, accountType: data.accountType },
    });

    revalidateAllAccountingPaths();
    revalidatePath("/dashboard/settings/pemetaan-akun");
    return { success: true, message: "Akun COA berhasil disimpan." };
  } catch {
    return { success: false, error: "Kode akun COA sudah terdaftar atau gagal disimpan." };
  }
}

// ---------------------------------------------------------------------------
// 2. Cash & Bank Account + "Mode Kasir Mudah" (Quick Cash In / Cash Out)
// ---------------------------------------------------------------------------
export async function upsertCashBankAccountAction(
  formData: FormData
): Promise<AccountingActionResult> {
  const session = await requirePermission("accounting.manage");
  const parsed = cashBankAccountSchema.safeParse({
    id: formData.get("id")?.toString() || undefined,
    name: formData.get("name")?.toString() ?? "",
    bankName: formData.get("bankName")?.toString() ?? "",
    accountNumber: formData.get("accountNumber")?.toString() ?? "",
    coaCode: formData.get("coaCode")?.toString() ?? "",
    purpose: formData.get("purpose")?.toString() ?? "",
  });
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message ?? "Input tidak valid" };
  }

  const now = new Date();
  const data = parsed.data;
  if (data.id) {
    await db
      .update(cashBankAccounts)
      .set({
        name: data.name,
        bankName: data.bankName,
        accountNumber: data.accountNumber,
        coaCode: data.coaCode,
        purpose: data.purpose,
        updatedAt: now,
      })
      .where(eq(cashBankAccounts.id, data.id));
  } else {
    await db.insert(cashBankAccounts).values({
      id: `cb-${randomUUID().slice(0, 8)}`,
      name: data.name,
      bankName: data.bankName,
      accountNumber: data.accountNumber,
      coaCode: data.coaCode,
      purpose: data.purpose,
      isActive: true,
      updatedAt: now,
    });
  }

  await logAudit({
    actorId: session.userId,
    actorEmail: session.email,
    action: "CASH_BANK_ACCOUNT_SAVED",
    resource: "cash_bank_accounts",
    details: { name: data.name, coaCode: data.coaCode },
  });

  revalidateAllAccountingPaths();
  return { success: true, message: "Rekening Kas/Bank berhasil disimpan." };
}

export async function recordQuickCashTransactionAction(
  formData: FormData
): Promise<AccountingActionResult> {
  const session = await requirePermission("accounting.manage");
  const parsed = quickCashTxSchema.safeParse({
    direction: formData.get("direction")?.toString() ?? "CASH_OUT",
    entryDate: formData.get("entryDate")?.toString() ?? "",
    cashBankCoaCode: formData.get("cashBankCoaCode")?.toString() ?? "",
    counterCoaCode: formData.get("counterCoaCode")?.toString() ?? "",
    amount: formData.get("amount")?.toString() ?? "0",
    description: formData.get("description")?.toString() ?? "",
  });
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message ?? "Data transaksi tidak valid",
    };
  }

  const data = parsed.data;
  if (await isPeriodLocked(data.entryDate)) {
    return {
      success: false,
      error: `Periode ${data.entryDate.slice(0, 7)} sudah dikunci (Tutup Buku).`,
    };
  }

  // O(1) indexed lookup for only the 2 involved COA codes instead of full table scan
  const coas = await db
    .select({ code: chartOfAccounts.code, name: chartOfAccounts.name })
    .from(chartOfAccounts)
    .where(inArray(chartOfAccounts.code, [data.cashBankCoaCode, data.counterCoaCode]));
  const coaName = new Map(coas.map((c) => [c.code, c.name]));
  const cashAccountName = coaName.get(data.cashBankCoaCode) ?? data.cashBankCoaCode;
  const counterAccountName = coaName.get(data.counterCoaCode) ?? data.counterCoaCode;

  const lines =
    data.direction === "CASH_OUT"
      ? [
          {
            accountCode: data.counterCoaCode,
            accountName: counterAccountName,
            debit: data.amount,
            credit: 0,
            memo: data.description,
          },
          {
            accountCode: data.cashBankCoaCode,
            accountName: cashAccountName,
            debit: 0,
            credit: data.amount,
            memo: data.description,
          },
        ]
      : [
          {
            accountCode: data.cashBankCoaCode,
            accountName: cashAccountName,
            debit: data.amount,
            credit: 0,
            memo: data.description,
          },
          {
            accountCode: data.counterCoaCode,
            accountName: counterAccountName,
            debit: 0,
            credit: data.amount,
            memo: data.description,
          },
        ];

  await insertBalancedJournalEntry({
    entryDate: data.entryDate,
    description: data.description,
    sourceType: data.direction,
    createdBy: session.name,
    lines,
  });

  await logAudit({
    actorId: session.userId,
    actorEmail: session.email,
    action: data.direction === "CASH_OUT" ? "QUICK_CASH_OUT_POSTED" : "QUICK_CASH_IN_POSTED",
    resource: "journal_entries",
    details: data,
  });

  revalidateAllAccountingPaths();
  return {
    success: true,
    message:
      data.direction === "CASH_OUT"
        ? "Pengeluaran kas otomatis dijurnal ke Buku Besar & Laporan Keuangan."
        : "Penerimaan kas otomatis dijurnal ke Buku Besar & Laporan Keuangan.",
  };
}

// ---------------------------------------------------------------------------
// 3. 1-Click Sync KSP Operational Transactions + Manual Adjustment + Accrual
// ---------------------------------------------------------------------------
export async function syncKspJournalsAction(): Promise<AccountingActionResult> {
  const session = await requirePermission("accounting.manage");
  const createdCount = await syncAllKspTransactionsToJournal(session.name);

  await logAudit({
    actorId: session.userId,
    actorEmail: session.email,
    action: "KSP_JOURNALS_SYNCED",
    resource: "journal_entries",
    details: { createdCount },
  });

  revalidateAllAccountingPaths();
  return {
    success: true,
    message:
      createdCount > 0
        ? `${createdCount} transaksi Simpan Pinjam baru berhasil dijurnal otomatis.`
        : "Seluruh transaksi Simpan Pinjam sudah tersinkronisasi lengkap di Jurnal Umum.",
  };
}

export async function createManualJournalAction(payload: {
  entryDate: string;
  description: string;
  lines: Array<{ accountCode: string; debit: number; credit: number; memo?: string }>;
}): Promise<AccountingActionResult> {
  const session = await requirePermission("accounting.manage");
  const parsed = manualJournalSchema.safeParse(payload);
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message ?? "Jurnal tidak seimbang" };
  }

  if (await isPeriodLocked(parsed.data.entryDate)) {
    return {
      success: false,
      error: `Periode ${parsed.data.entryDate.slice(0, 7)} sudah dikunci (Tutup Buku).`,
    };
  }

  // O(K) indexed lookup for only the involved COA codes instead of full table scan
  const targetCodes = Array.from(new Set(parsed.data.lines.map((l) => l.accountCode)));
  const coas = await db
    .select({ code: chartOfAccounts.code, name: chartOfAccounts.name })
    .from(chartOfAccounts)
    .where(inArray(chartOfAccounts.code, targetCodes));
  const coaName = new Map(coas.map((c) => [c.code, c.name]));

  const res = await insertBalancedJournalEntry({
    entryDate: parsed.data.entryDate,
    description: parsed.data.description,
    sourceType: "MANUAL_ADJUSTMENT",
    createdBy: session.name,
    lines: parsed.data.lines.map((l) => ({
      accountCode: l.accountCode,
      accountName: coaName.get(l.accountCode) ?? l.accountCode,
      debit: l.debit,
      credit: l.credit,
      memo: l.memo ?? parsed.data.description,
    })),
  });

  if (!res.created) {
    return { success: false, error: "Gagal menyimpan jurnal penyesuaian." };
  }

  await logAudit({
    actorId: session.userId,
    actorEmail: session.email,
    action: "MANUAL_JOURNAL_CREATED",
    resource: "journal_entries",
    details: { journalId: res.journalId, description: parsed.data.description },
  });

  revalidateAllAccountingPaths();
  return { success: true, message: "Jurnal penyesuaian berhasil diposting." };
}

export async function postMonthlySavingsInterestAccrualAction(
  periodMonth: string
): Promise<AccountingActionResult> {
  const session = await requirePermission("accounting.manage");
  const entryDate = `${periodMonth}-28`;
  if (await isPeriodLocked(entryDate)) {
    return { success: false, error: `Periode ${periodMonth} sudah dikunci.` };
  }

  const accrualCode = "2130-01";
  const taxCode = "2150-01";
  const [apSummary, coaMap, targetCoas] = await Promise.all([
    getApSimpananSummary(),
    resolveKspCoaMap(),
    db
      .select({ code: chartOfAccounts.code, name: chartOfAccounts.name })
      .from(chartOfAccounts)
      .where(inArray(chartOfAccounts.code, [accrualCode, taxCode])),
  ]);

  const grossAmount = apSummary.estimatedMonthlyInterestAccrual;
  if (grossAmount <= 0) {
    return { success: false, error: "Belum ada saldo simpanan aktif untuk dihitung bunganya." };
  }

  const taxAmount = Math.min(grossAmount, Math.max(0, apSummary.estimatedMonthlyTaxPph42));
  const netMemberAmount = Math.max(0, grossAmount - taxAmount);

  const coaByCode = new Map(targetCoas.map((c) => [c.code, c.name]));
  const accrualName = coaByCode.get(accrualCode) ?? "Hutang Bunga Simpanan";
  const taxName = coaByCode.get(taxCode) ?? "Hutang PPh Final Pasal 4(2) Simpanan";

  const lines = [
    {
      accountCode: coaMap.biayaBungaSimpanan.code,
      accountName: coaMap.biayaBungaSimpanan.name,
      debit: grossAmount,
      credit: 0,
      memo: `Beban bunga simpanan bruto ${periodMonth}`,
    },
    {
      accountCode: accrualCode,
      accountName: accrualName,
      debit: 0,
      credit: netMemberAmount,
      memo: `Kewajiban bunga simpanan bersih anggota ${periodMonth}`,
    },
  ];

  if (taxAmount > 0) {
    lines.push({
      accountCode: taxCode,
      accountName: taxName,
      debit: 0,
      credit: taxAmount,
      memo: `Potongan PPh Final Pasal 4(2) 10% (PP 15/2009) ${periodMonth}`,
    });
  }

  const res = await insertBalancedJournalEntry({
    entryDate,
    description: `Akrual Bunga Simpanan & Pemotongan PPh 4(2) Periode ${periodMonth}`,
    sourceType: "ACCRUAL_SAVINGS_INTEREST",
    sourceKey: `ACCRUAL_SAV_INT:${periodMonth}`,
    createdBy: session.name,
    lines,
  });

  if (!res.created) {
    return {
      success: false,
      error: `Akrual bunga simpanan untuk periode ${periodMonth} sudah pernah diposting.`,
    };
  }

  await logAudit({
    actorId: session.userId,
    actorEmail: session.email,
    action: "SAVINGS_INTEREST_ACCRUAL_POSTED",
    resource: "journal_entries",
    details: { periodMonth, grossAmount, netMemberAmount, taxAmount },
  });

  revalidateAllAccountingPaths();
  revalidatePath("/dashboard/akuntansi/perubahan-ekuitas");
  revalidatePath("/dashboard/akuntansi/arus-kas");
  return {
    success: true,
    message:
      taxAmount > 0
        ? `Akrual bunga ${periodMonth} berhasil dijurnal (Bersih Anggota Rp${netMemberAmount.toLocaleString("id-ID")} + Hutang PPh 4(2) Rp${taxAmount.toLocaleString("id-ID")}).`
        : `Akrual bunga simpanan periode ${periodMonth} berhasil dijurnal otomatis.`,
  };
}

export async function postLoanCkpnProvisionAction(
  periodMonth: string
): Promise<AccountingActionResult> {
  const session = await requirePermission("accounting.manage");
  const entryDate = `${periodMonth}-28`;
  if (await isPeriodLocked(entryDate)) {
    return { success: false, error: `Periode ${periodMonth} sudah dikunci.` };
  }

  const { getArPinjamanSummary } = await import("./service");
  const arSummary = await getArPinjamanSummary();
  const delta = arSummary.recommendedCkpnAmount - arSummary.currentCkpnBalance;

  if (delta <= 0) {
    return {
      success: false,
      error: `Saldo CKPN saat ini (Rp${arSummary.currentCkpnBalance.toLocaleString("id-ID")}) sudah mencukupi kebutuhan SAK EP (Rp${arSummary.recommendedCkpnAmount.toLocaleString("id-ID")}).`,
    };
  }

  const ckpnCode = "1130-99";
  const expenseCode = "5120-01";
  const targetCoas = await db
    .select({ code: chartOfAccounts.code, name: chartOfAccounts.name })
    .from(chartOfAccounts)
    .where(inArray(chartOfAccounts.code, [ckpnCode, expenseCode]));
  const nameByCode = new Map(targetCoas.map((c) => [c.code, c.name]));

  const res = await insertBalancedJournalEntry({
    entryDate,
    description: `Pembentukan Penyisihan CKPN Piutang Pinjaman (SAK EP) Periode ${periodMonth}`,
    sourceType: "AUTO_CKPN_PROVISION",
    sourceKey: `CKPN:${periodMonth}:${arSummary.recommendedCkpnAmount}`,
    createdBy: session.name,
    lines: [
      {
        accountCode: expenseCode,
        accountName: nameByCode.get(expenseCode) ?? "Beban Penyisihan Piutang Tak Tertagih (CKPN)",
        debit: delta,
        credit: 0,
        memo: `Penyesuaian beban CKPN SAK EP ${periodMonth}`,
      },
      {
        accountCode: ckpnCode,
        accountName: nameByCode.get(ckpnCode) ?? "Cadangan Kerugian Penurunan Nilai (CKPN) Piutang",
        debit: 0,
        credit: delta,
        memo: `Cadangan kontra-aset CKPN piutang pinjaman ${periodMonth}`,
      },
    ],
  });

  if (!res.created) {
    return {
      success: false,
      error: `Jurnal penyesuaian CKPN periode ${periodMonth} dengan nominal ini sudah tercatat.`,
    };
  }

  await logAudit({
    actorId: session.userId,
    actorEmail: session.email,
    action: "CKPN_PROVISION_POSTED",
    resource: "journal_entries",
    details: { periodMonth, delta, recommendedCkpn: arSummary.recommendedCkpnAmount },
  });

  revalidateAllAccountingPaths();
  revalidatePath("/dashboard/akuntansi/perubahan-ekuitas");
  revalidatePath("/dashboard/akuntansi/arus-kas");
  return {
    success: true,
    message: `Jurnal pembentukan CKPN SAK EP sebesar Rp${delta.toLocaleString("id-ID")} berhasil diposting ke Neraca & Laporan PHU.`,
  };
}

// ---------------------------------------------------------------------------
// 4. Period Lock / Unlock (Tutup Buku Bulanan Sederhana)
// ---------------------------------------------------------------------------
export async function toggleAccountingPeriodLockAction(
  periodMonth: string,
  lock: boolean
): Promise<AccountingActionResult> {
  const session = await requirePermission("accounting.manage");
  const now = new Date();

  await db
    .insert(accountingPeriods)
    .values({
      id: `prd-${periodMonth}`,
      periodMonth,
      isClosed: lock,
      closedBy: lock ? session.name : null,
      closedAt: lock ? now : null,
    })
    .onConflictDoUpdate({
      target: accountingPeriods.periodMonth,
      set: {
        isClosed: lock,
        closedBy: lock ? session.name : null,
        closedAt: lock ? now : null,
      },
    });

  await logAudit({
    actorId: session.userId,
    actorEmail: session.email,
    action: lock ? "ACCOUNTING_PERIOD_CLOSED" : "ACCOUNTING_PERIOD_REOPENED",
    resource: "accounting_periods",
    details: { periodMonth, lock },
  });

  revalidateAllAccountingPaths();
  return {
    success: true,
    message: lock
      ? `Periode buku ${periodMonth} berhasil dikunci (Tutup Buku).`
      : `Periode buku ${periodMonth} dibuka kembali.`,
  };
}
