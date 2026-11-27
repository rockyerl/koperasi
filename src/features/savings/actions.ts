"use server";

import { randomUUID } from "crypto";
import { revalidatePath } from "next/cache";
import { and, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  echelons,
  loanInstallments,
  members,
  savingsTransactions,
  shuDistributions,
} from "@/db/schema";
import { requirePermission } from "@/lib/auth/context";
import { logAudit } from "@/lib/audit";
import { syncAllKspTransactionsToJournal } from "@/features/accounting/auto-journal";
import { calculateRatShuAllocation } from "@/features/accounting/calculations";
import { getFinancialReports } from "@/features/accounting/service";
import { getPayrollBillingSchedule, type PayrollBillingMemberRow } from "./service";
import {
  addShuSchema,
  confirmIdsSchema,
  createManualSavingsSchema,
  generateAutoShuSchema,
  generatePayrollBillingSchema,
} from "./dto";

export interface SavingsActionResult {
  success: boolean;
  message?: string;
  error?: string;
  payrollRows?: PayrollBillingMemberRow[];
}

export async function confirmSavingsAction(ids: string[]): Promise<SavingsActionResult> {
  const session = await requirePermission("savings.confirm");
  const parsed = confirmIdsSchema.safeParse({ ids });
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message ?? "ID tidak valid" };
  }

  const now = new Date();
  await db
    .update(savingsTransactions)
    .set({
      status: "CONFIRMED",
      confirmedBy: session.name,
      confirmedAt: now,
      updatedAt: now,
    })
    .where(inArray(savingsTransactions.id, parsed.data.ids));

  await logAudit({
    actorId: session.userId,
    actorEmail: session.email,
    action: "SAVINGS_PAYMENT_CONFIRMED",
    resource: "savings_transactions",
    details: { count: parsed.data.ids.length, ids: parsed.data.ids },
  });

  await syncAllKspTransactionsToJournal(session.name);

  revalidatePath("/dashboard/simpanan/pokok");
  revalidatePath("/dashboard/simpanan/wajib");
  revalidatePath("/dashboard/simpanan/sukarela");
  revalidatePath("/dashboard/simpanan/buku-tabungan");
  revalidatePath("/dashboard/akuntansi/jurnal");
  revalidatePath("/dashboard/akuntansi/ap-simpanan");
  revalidatePath("/dashboard");

  return { success: true, message: "Pembayaran berhasil dikonfirmasi & otomatis dijurnal." };
}

/**
 * Walk-in / Loket Manual Savings Deposit Action.
 * Computes running balance via O(1) SQLite SUM aggregate rather than fetching all member history.
 */
export async function createManualSavingsAction(formData: FormData): Promise<SavingsActionResult> {
  const session = await requirePermission("savings.confirm");
  const parsed = createManualSavingsSchema.safeParse({
    memberId: formData.get("memberId")?.toString() ?? "",
    type: formData.get("type")?.toString() ?? "SUKARELA_TRANSFER",
    amount: formData.get("amount")?.toString() ?? "0",
    transactionDate:
      formData.get("transactionDate")?.toString() || new Date().toISOString().slice(0, 10),
    autoConfirm: formData.get("autoConfirm") === "true" || formData.get("autoConfirm") === "on",
    notes: formData.get("notes")?.toString() ?? "",
  });

  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message ?? "Input setoran tidak valid",
    };
  }

  const [member] = await db
    .select()
    .from(members)
    .where(eq(members.id, parsed.data.memberId))
    .limit(1);

  if (!member) {
    return { success: false, error: "Anggota tidak ditemukan." };
  }
  if (member.status !== "AKTIF") {
    return {
      success: false,
      error: `Setoran ditolak: status keanggotaan ${member.name} saat ini ${member.status}.`,
    };
  }

  const typeGroup =
    parsed.data.type === "SUKARELA_PAYROLL" || parsed.data.type === "SUKARELA_TRANSFER"
      ? ["SUKARELA_PAYROLL", "SUKARELA_TRANSFER"]
      : [parsed.data.type];

  const [balAgg] = await db
    .select({
      net: sql<number>`coalesce(sum(case when ${savingsTransactions.direction} = 'SETORAN' then ${savingsTransactions.amount} else -${savingsTransactions.amount} end), 0)`,
    })
    .from(savingsTransactions)
    .where(
      and(
        eq(savingsTransactions.memberId, member.id),
        eq(savingsTransactions.status, "CONFIRMED"),
        inArray(savingsTransactions.type, typeGroup)
      )
    );

  const currentBalance = Math.max(0, Number(balAgg?.net ?? 0));
  const now = new Date();
  const id = `sav-man-${randomUUID().slice(0, 8)}`;
  const status = parsed.data.autoConfirm ? "CONFIRMED" : "PENDING";

  await db.insert(savingsTransactions).values({
    id,
    memberId: member.id,
    type: parsed.data.type,
    direction: "SETORAN",
    amount: parsed.data.amount,
    balanceAfter: currentBalance + parsed.data.amount,
    transactionDate: parsed.data.transactionDate,
    periodMonth: parsed.data.transactionDate.slice(0, 7),
    status,
    confirmedBy: parsed.data.autoConfirm ? session.name : null,
    confirmedAt: parsed.data.autoConfirm ? now : null,
    notes: parsed.data.notes || "Setoran loket manual",
    createdAt: now,
    updatedAt: now,
  });

  if (parsed.data.autoConfirm) {
    await syncAllKspTransactionsToJournal(session.name);
  }

  await logAudit({
    actorId: session.userId,
    actorEmail: session.email,
    action: "MANUAL_SAVINGS_DEPOSIT_CREATED",
    resource: "savings_transactions",
    details: {
      id,
      memberId: member.id,
      type: parsed.data.type,
      amount: parsed.data.amount,
      status,
    },
  });

  revalidatePath("/dashboard/simpanan/pokok");
  revalidatePath("/dashboard/simpanan/wajib");
  revalidatePath("/dashboard/simpanan/sukarela");
  revalidatePath("/dashboard/simpanan/buku-tabungan");
  revalidatePath("/dashboard/akuntansi/jurnal");
  revalidatePath("/dashboard/akuntansi/ap-simpanan");
  revalidatePath("/dashboard");

  return {
    success: true,
    message: `Setoran ${parsed.data.type} sebesar Rp${parsed.data.amount.toLocaleString("id-ID")} atas nama ${member.name} berhasil disimpan${parsed.data.autoConfirm ? " & dijurnal otomatis" : ""}.`,
  };
}

/**
 * Generates idempotent monthly payroll savings billing (WAJIB + SUKARELA_PAYROLL) from Echelon rates
 * in O(M) time using a Set<memberId:type> existence lookup and single batch insert, and returns
 * the combined HRD payroll schedule (Simpanan + Cicilan) for immediate CSV export.
 */
export async function generateMonthlyPayrollBillingAction(
  periodMonth: string
): Promise<SavingsActionResult> {
  const session = await requirePermission("savings.confirm");
  const parsed = generatePayrollBillingSchema.safeParse({ periodMonth });
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message ?? "Periode tidak valid" };
  }

  const [activeMembers, existingPeriodTx] = await Promise.all([
    db
      .select({
        id: members.id,
        mandatoryDeduction: echelons.mandatoryDeduction,
        voluntaryDeduction: echelons.voluntaryDeduction,
      })
      .from(members)
      .leftJoin(echelons, eq(members.echelonId, echelons.id))
      .where(eq(members.status, "AKTIF")),
    db
      .select({
        memberId: savingsTransactions.memberId,
        type: savingsTransactions.type,
      })
      .from(savingsTransactions)
      .where(
        and(
          eq(savingsTransactions.periodMonth, periodMonth),
          eq(savingsTransactions.direction, "SETORAN"),
          inArray(savingsTransactions.type, ["WAJIB", "SUKARELA_PAYROLL"])
        )
      ),
  ]);

  const existingSet = new Set(existingPeriodTx.map((t) => `${t.memberId}:${t.type}`));
  const now = new Date();
  const billingDate = `${periodMonth}-25`;
  const toInsert: Array<typeof savingsTransactions.$inferInsert> = [];

  for (const m of activeMembers) {
    const wajibAmt = Number(m.mandatoryDeduction ?? 0);
    const sukarelaAmt = Number(m.voluntaryDeduction ?? 0);

    if (wajibAmt > 0 && !existingSet.has(`${m.id}:WAJIB`)) {
      toInsert.push({
        id: `sav-pay-w-${randomUUID().slice(0, 8)}`,
        memberId: m.id,
        type: "WAJIB",
        direction: "SETORAN",
        amount: wajibAmt,
        balanceAfter: wajibAmt,
        transactionDate: billingDate,
        periodMonth,
        status: "PENDING",
        confirmedBy: null,
        confirmedAt: null,
        notes: `Tagihan potong gaji Simpanan Wajib ${periodMonth}`,
        createdAt: now,
        updatedAt: now,
      });
    }

    if (sukarelaAmt > 0 && !existingSet.has(`${m.id}:SUKARELA_PAYROLL`)) {
      toInsert.push({
        id: `sav-pay-s-${randomUUID().slice(0, 8)}`,
        memberId: m.id,
        type: "SUKARELA_PAYROLL",
        direction: "SETORAN",
        amount: sukarelaAmt,
        balanceAfter: sukarelaAmt,
        transactionDate: billingDate,
        periodMonth,
        status: "PENDING",
        confirmedBy: null,
        confirmedAt: null,
        notes: `Tagihan potong gaji Simpanan Sukarela ${periodMonth}`,
        createdAt: now,
        updatedAt: now,
      });
    }
  }

  if (toInsert.length > 0) {
    await db.insert(savingsTransactions).values(toInsert);
  }

  const payrollRows = await getPayrollBillingSchedule(periodMonth);

  await logAudit({
    actorId: session.userId,
    actorEmail: session.email,
    action: "MONTHLY_PAYROLL_BILLING_GENERATED",
    resource: "savings_transactions",
    details: { periodMonth, createdSavingsRows: toInsert.length, memberCount: payrollRows.length },
  });

  revalidatePath("/dashboard/simpanan/wajib");
  revalidatePath("/dashboard/simpanan/sukarela");
  revalidatePath("/dashboard");

  return {
    success: true,
    payrollRows,
    message: `Tagihan potong gaji periode ${periodMonth} siap dikirim ke HRD (${toInsert.length} tagihan simpanan baru dibuat, berkas CSV terunduh).`,
  };
}

export async function confirmShuAction(ids: string[]): Promise<SavingsActionResult> {
  const session = await requirePermission("savings.confirm");
  const parsed = confirmIdsSchema.safeParse({ ids });
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message ?? "ID tidak valid" };
  }

  const now = new Date();
  await db
    .update(shuDistributions)
    .set({
      status: "CONFIRMED",
      confirmedBy: session.name,
      confirmedAt: now,
      updatedAt: now,
    })
    .where(inArray(shuDistributions.id, parsed.data.ids));

  await logAudit({
    actorId: session.userId,
    actorEmail: session.email,
    action: "SHU_PAYMENT_CONFIRMED",
    resource: "shu_distributions",
    details: { count: parsed.data.ids.length, ids: parsed.data.ids },
  });

  await syncAllKspTransactionsToJournal(session.name);

  revalidatePath("/dashboard/simpanan/shu");
  revalidatePath("/dashboard/akuntansi/jurnal");
  revalidatePath("/dashboard/akuntansi/ap-simpanan");
  return { success: true, message: "Pembayaran SHU berhasil dikonfirmasi & otomatis dijurnal." };
}

export async function createShuDistributionAction(
  formData: FormData
): Promise<SavingsActionResult> {
  const session = await requirePermission("savings.confirm");
  const parsed = addShuSchema.safeParse({
    memberId: formData.get("memberId")?.toString() ?? "",
    fiscalYear: formData.get("fiscalYear")?.toString() ?? "",
    amount: formData.get("amount")?.toString() ?? "",
  });

  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message ?? "Input SHU tidak valid" };
  }

  const [member] = await db
    .select()
    .from(members)
    .where(eq(members.id, parsed.data.memberId))
    .limit(1);

  if (!member) {
    return { success: false, error: "Data anggota tidak ditemukan." };
  }

  const now = new Date();
  const id = `shu-${randomUUID().slice(0, 8)}`;

  await db.insert(shuDistributions).values({
    id,
    memberId: member.id,
    echelonId: member.echelonId,
    fiscalYear: parsed.data.fiscalYear,
    amount: parsed.data.amount,
    distributionDate: now.toISOString().slice(0, 10),
    status: "PENDING",
    confirmedBy: null,
    confirmedAt: null,
    createdAt: now,
    updatedAt: now,
  });

  await logAudit({
    actorId: session.userId,
    actorEmail: session.email,
    action: "SHU_DISTRIBUTION_CREATED",
    resource: "shu_distributions",
    details: {
      id,
      memberId: member.id,
      fiscalYear: parsed.data.fiscalYear,
      amount: parsed.data.amount,
    },
  });

  revalidatePath("/dashboard/simpanan/shu");
  return { success: true, message: "Data Sisa Hasil Usaha berhasil ditambahkan." };
}

/**
 * 1-Click Automated RAT SHU Distribution Generator (Jasa Modal + Jasa Usaha).
 * Aggregates member modal & interest contributions in SQLite (O(M) transfer) and runs
 * linear O(M) allocation against PHU netShu.
 */
export async function generateAutomatedShuAction(formData: FormData): Promise<SavingsActionResult> {
  const session = await requirePermission("savings.confirm");
  const parsed = generateAutoShuSchema.safeParse({
    fiscalYear: formData.get("fiscalYear")?.toString() ?? "2026",
    jasaModalPercent: formData.get("jasaModalPercent")?.toString() ?? "25",
    jasaUsahaPercent: formData.get("jasaUsahaPercent")?.toString() ?? "30",
  });

  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message ?? "Parameter SHU tidak valid",
    };
  }

  const { fiscalYear, jasaModalPercent, jasaUsahaPercent } = parsed.data;

  const [reports, activeMembers, modalAgg, interestAgg, existingShu] = await Promise.all([
    getFinancialReports(),
    db
      .select({
        id: members.id,
        nip: members.nip,
        name: members.name,
        echelonId: members.echelonId,
      })
      .from(members)
      .where(eq(members.status, "AKTIF")),
    db
      .select({
        memberId: savingsTransactions.memberId,
        modalNet: sql<number>`coalesce(sum(case when ${savingsTransactions.direction} = 'SETORAN' then ${savingsTransactions.amount} else -${savingsTransactions.amount} end), 0)`,
      })
      .from(savingsTransactions)
      .where(
        and(
          eq(savingsTransactions.status, "CONFIRMED"),
          inArray(savingsTransactions.type, ["POKOK", "WAJIB"])
        )
      )
      .groupBy(savingsTransactions.memberId),
    db
      .select({
        memberId: loanInstallments.memberId,
        interestPaid: sql<number>`coalesce(sum(${loanInstallments.interestAmount}), 0)`,
      })
      .from(loanInstallments)
      .where(eq(loanInstallments.status, "CONFIRMED"))
      .groupBy(loanInstallments.memberId),
    db
      .select({
        id: shuDistributions.id,
        memberId: shuDistributions.memberId,
        status: shuDistributions.status,
      })
      .from(shuDistributions)
      .where(eq(shuDistributions.fiscalYear, fiscalYear)),
  ]);

  const netShu = reports.incomeStatement.netShu;
  if (netShu <= 0) {
    return {
      success: false,
      error: "SHU Bersih pada Laporan Laba Rugi (PHU) saat ini belum positif untuk dialokasikan.",
    };
  }

  const modalByMember = new Map(
    modalAgg.map((r) => [r.memberId, Math.max(0, Number(r.modalNet ?? 0))])
  );
  const interestByMember = new Map(
    interestAgg.map((r) => [r.memberId, Math.max(0, Number(r.interestPaid ?? 0))])
  );

  const calc = calculateRatShuAllocation({
    netShu,
    jasaModalPercent,
    jasaUsahaPercent,
    members: activeMembers.map((m) => ({
      memberId: m.id,
      nip: m.nip,
      memberName: m.name,
      echelonId: m.echelonId,
      modalBalance: modalByMember.get(m.id) ?? 0,
      loanInterestPaid: interestByMember.get(m.id) ?? 0,
    })),
  });

  if (calc.allocations.length === 0) {
    return {
      success: false,
      error:
        "Belum ada partisipasi modal (Simpanan Pokok/Wajib) atau jasa pinjaman anggota terkonfirmasi.",
    };
  }

  const confirmedMembers = new Set(
    existingShu.filter((s) => s.status === "CONFIRMED").map((s) => s.memberId)
  );
  const pendingIdsToReplace = existingShu.filter((s) => s.status === "PENDING").map((s) => s.id);

  const now = new Date();
  const today = now.toISOString().slice(0, 10);

  const rowsToInsert = calc.allocations
    .filter((a) => !confirmedMembers.has(a.memberId))
    .map((a) => ({
      id: `shu-auto-${randomUUID().slice(0, 8)}`,
      memberId: a.memberId,
      echelonId: a.echelonId,
      fiscalYear,
      amount: a.totalShuAmount,
      distributionDate: today,
      status: "PENDING",
      confirmedBy: null,
      confirmedAt: null,
      createdAt: now,
      updatedAt: now,
    }));

  await db.transaction(async (tx) => {
    if (pendingIdsToReplace.length > 0) {
      await tx.delete(shuDistributions).where(inArray(shuDistributions.id, pendingIdsToReplace));
    }
    if (rowsToInsert.length > 0) {
      await tx.insert(shuDistributions).values(rowsToInsert);
    }
  });

  await logAudit({
    actorId: session.userId,
    actorEmail: session.email,
    action: "AUTOMATED_RAT_SHU_GENERATED",
    resource: "shu_distributions",
    details: {
      fiscalYear,
      netShu,
      jasaModalPercent,
      jasaUsahaPercent,
      allocatedMembers: rowsToInsert.length,
    },
  });

  revalidatePath("/dashboard/simpanan/shu");
  revalidatePath("/dashboard/akuntansi/ap-simpanan");

  return {
    success: true,
    message: `Kalkulasi SHU RAT ${fiscalYear} selesai: dari SHU Bersih Rp${netShu.toLocaleString("id-ID")}, teralokasi ke ${rowsToInsert.length} anggota aktif (Jasa Modal ${jasaModalPercent}% + Jasa Usaha ${jasaUsahaPercent}%).`,
  };
}
