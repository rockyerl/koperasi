"use server";

import { randomUUID } from "crypto";
import { revalidatePath } from "next/cache";
import { and, asc, eq, inArray, ne, sql } from "drizzle-orm";
import { db } from "@/db";
import { loanDocuments, loanInstallments, loanSettlements, loans, members } from "@/db/schema";
import { requirePermission } from "@/lib/auth/context";
import { logAudit } from "@/lib/audit";
import { syncAllKspTransactionsToJournal } from "@/features/accounting/auto-journal";
import { getKspPrudentialMetrics } from "@/features/accounting/service";
import { isObjectStorageConfigured, uploadKspObject } from "@/lib/storage";
import {
  calculateLoanSimulation,
  evaluateBmppAndLiquidity,
  parseAndMatchPayrollCsv,
} from "./calculations";
import { confirmLoanIdsSchema, createWalkInLoanSchema, importInstallmentsSchema } from "./dto";

export interface LoanActionResult {
  success: boolean;
  message?: string;
  error?: string;
}

/**
 * Atomically confirms target installments, reduces remainingPrincipal/remainingInterest on parent
 * loans in O(K) via Map aggregation, and marks loans PAID_OFF when all installments are settled.
 */
async function confirmInstallmentIdsAtomically(params: {
  ids: string[];
  paidDate: string;
  actorName: string;
}): Promise<{ confirmedCount: number; paidOffLoansCount: number }> {
  const now = new Date();

  return db.transaction(async (tx) => {
    const pendingTargets = await tx
      .select({
        id: loanInstallments.id,
        loanId: loanInstallments.loanId,
        principalAmount: loanInstallments.principalAmount,
        interestAmount: loanInstallments.interestAmount,
      })
      .from(loanInstallments)
      .where(
        and(inArray(loanInstallments.id, params.ids), ne(loanInstallments.status, "CONFIRMED"))
      );

    if (pendingTargets.length === 0) {
      return { confirmedCount: 0, paidOffLoansCount: 0 };
    }

    const targetIds = pendingTargets.map((t) => t.id);

    await tx
      .update(loanInstallments)
      .set({
        status: "CONFIRMED",
        paidDate: params.paidDate,
        confirmedBy: params.actorName,
        confirmedAt: now,
        updatedAt: now,
      })
      .where(inArray(loanInstallments.id, targetIds));

    // Aggregate newly paid principal & interest per loan in O(K)
    const paidByLoan = new Map<string, { principal: number; interest: number }>();
    for (const item of pendingTargets) {
      const cur = paidByLoan.get(item.loanId) ?? { principal: 0, interest: 0 };
      cur.principal += item.principalAmount;
      cur.interest += item.interestAmount;
      paidByLoan.set(item.loanId, cur);
    }

    const affectedLoanIds = Array.from(paidByLoan.keys());
    const [loanRows, remainingCounts] = await Promise.all([
      tx.select().from(loans).where(inArray(loans.id, affectedLoanIds)),
      tx
        .select({
          loanId: loanInstallments.loanId,
          unpaidCount: sql<number>`coalesce(sum(case when ${loanInstallments.status} != 'CONFIRMED' then 1 else 0 end), 0)`,
        })
        .from(loanInstallments)
        .where(inArray(loanInstallments.loanId, affectedLoanIds))
        .groupBy(loanInstallments.loanId),
    ]);

    const unpaidCountByLoan = new Map(
      remainingCounts.map((r) => [r.loanId, Number(r.unpaidCount ?? 0)])
    );

    let paidOffLoansCount = 0;

    for (const loan of loanRows) {
      const delta = paidByLoan.get(loan.id);
      if (!delta) continue;

      const nextPrincipal = Math.max(0, loan.remainingPrincipal - delta.principal);
      const nextInterest = Math.max(0, loan.remainingInterest - delta.interest);
      const unpaidLeft = unpaidCountByLoan.get(loan.id) ?? 0;
      const isNowPaidOff = nextPrincipal === 0 && unpaidLeft === 0;

      if (isNowPaidOff && loan.status !== "PAID_OFF") {
        paidOffLoansCount += 1;
      }

      await tx
        .update(loans)
        .set({
          remainingPrincipal: nextPrincipal,
          remainingInterest: nextInterest,
          status: isNowPaidOff ? "PAID_OFF" : loan.status,
          updatedAt: now,
        })
        .where(eq(loans.id, loan.id));
    }

    return { confirmedCount: pendingTargets.length, paidOffLoansCount };
  });
}

export async function confirmInstallmentsAction(ids: string[]): Promise<LoanActionResult> {
  const session = await requirePermission("loans.confirm");
  const parsed = confirmLoanIdsSchema.safeParse({ ids });
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message ?? "ID cicilan tidak valid" };
  }

  const today = new Date().toISOString().slice(0, 10);
  const { confirmedCount, paidOffLoansCount } = await confirmInstallmentIdsAtomically({
    ids: parsed.data.ids,
    paidDate: today,
    actorName: session.name,
  });

  await logAudit({
    actorId: session.userId,
    actorEmail: session.email,
    action: "INSTALLMENT_CONFIRMED",
    resource: "loan_installments",
    details: { confirmedCount, paidOffLoansCount, ids: parsed.data.ids },
  });

  await syncAllKspTransactionsToJournal(session.name);

  revalidatePath("/dashboard/pinjaman/cicilan");
  revalidatePath("/dashboard/pinjaman");
  revalidatePath("/dashboard/pinjaman/buku-hutang");
  revalidatePath("/dashboard/akuntansi/jurnal");
  revalidatePath("/dashboard/akuntansi/ar-pinjaman");
  revalidatePath("/dashboard");

  const paidOffSuffix =
    paidOffLoansCount > 0 ? ` (${paidOffLoansCount} pinjaman otomatis berstatus Lunas)` : "";

  return {
    success: true,
    message: `${confirmedCount} cicilan dikonfirmasi, sisa pokok diperbarui & otomatis dijurnal${paidOffSuffix}.`,
  };
}

export async function importInstallmentsAction(formData: FormData): Promise<LoanActionResult> {
  const session = await requirePermission("loans.confirm");
  const parsed = importInstallmentsSchema.safeParse({
    paymentDate: formData.get("paymentDate")?.toString() ?? "",
    fileName: formData.get("fileName")?.toString() ?? "",
    csvContent: formData.get("csvContent")?.toString() ?? undefined,
  });
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message ?? "Data import cicilan tidak lengkap",
    };
  }

  const { paymentDate, fileName, csvContent } = parsed.data;

  const unpaidRows = await db
    .select({
      id: loanInstallments.id,
      nip: members.nip,
      memberName: members.name,
      totalAmount: loanInstallments.totalAmount,
      dueDate: loanInstallments.dueDate,
    })
    .from(loanInstallments)
    .innerJoin(members, eq(loanInstallments.memberId, members.id))
    .where(ne(loanInstallments.status, "CONFIRMED"))
    .orderBy(asc(loanInstallments.dueDate), asc(loanInstallments.installmentNumber));

  let targetIds: string[] = [];
  let anomalyNote = "";

  if (csvContent && csvContent.trim().length > 0) {
    const recon = parseAndMatchPayrollCsv(csvContent, unpaidRows);
    if (recon.parsedRowCount === 0) {
      return {
        success: false,
        error: "Isi berkas CSV kosong atau tidak memiliki kolom NIP dan Nominal yang valid.",
      };
    }
    targetIds = recon.matchedIds;
    if (recon.underpaidAnomalies.length > 0 || recon.unmatchedNips.length > 0) {
      anomalyNote = ` (${recon.underpaidAnomalies.length} kurang potong, ${recon.unmatchedNips.length} NIP tanpa tagihan aktif)`;
    }
    if (targetIds.length === 0) {
      return {
        success: false,
        error: `Dari ${recon.parsedRowCount} baris CSV HRD, belum ada NIP dengan nominal cukup yang cocok dengan cicilan terbuka${anomalyNote}.`,
      };
    }
  } else {
    targetIds = unpaidRows.map((r) => r.id);
  }

  const { confirmedCount, paidOffLoansCount } = await confirmInstallmentIdsAtomically({
    ids: targetIds,
    paidDate: paymentDate,
    actorName: session.name,
  });

  await logAudit({
    actorId: session.userId,
    actorEmail: session.email,
    action: "INSTALLMENT_IMPORT_PROCESSED",
    resource: "loan_installments",
    details: { paymentDate, fileName, confirmedCount, paidOffLoansCount, anomalyNote },
  });

  await syncAllKspTransactionsToJournal(session.name);

  revalidatePath("/dashboard/pinjaman/cicilan");
  revalidatePath("/dashboard/pinjaman");
  revalidatePath("/dashboard/pinjaman/buku-hutang");
  revalidatePath("/dashboard/akuntansi/jurnal");
  revalidatePath("/dashboard/akuntansi/ar-pinjaman");
  revalidatePath("/dashboard");

  return {
    success: true,
    message: `Berkas ${fileName} berhasil direkonsiliasi: ${confirmedCount} cicilan terkonfirmasi & dijurnal otomatis pada ${paymentDate}${anomalyNote}.`,
  };
}

export async function createWalkInLoanAction(formData: FormData): Promise<LoanActionResult> {
  const session = await requirePermission("loans.confirm");
  const parsed = createWalkInLoanSchema.safeParse({
    memberId: formData.get("memberId")?.toString() ?? "",
    requestedAmount: formData.get("requestedAmount")?.toString() ?? "",
    tenorMonths: formData.get("tenorMonths")?.toString() ?? "12",
    interestMethod: formData.get("interestMethod")?.toString() || "FLAT",
    annualInterestRate: formData.get("annualInterestRate")?.toString() ?? "10",
    reviewNote: formData.get("reviewNote")?.toString() ?? "",
  });

  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message ?? "Input pengajuan pinjaman loket tidak valid",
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
      error: `Pengajuan ditolak: status keanggotaan ${member.name} saat ini ${member.status}.`,
    };
  }

  // Permenkop UKM No. 8/2023 Pasal 42 & Pasal 47: O(1) BMPP concentration limit check
  const [activeLoanAgg, prudential] = await Promise.all([
    db
      .select({
        activePrincipal: sql<number>`coalesce(sum(${loans.remainingPrincipal}), 0)`,
      })
      .from(loans)
      .where(and(eq(loans.memberId, member.id), inArray(loans.status, ["ACTIVE", "DISBURSED"]))),
    getKspPrudentialMetrics(),
  ]);

  const bmpp = evaluateBmppAndLiquidity({
    isRelatedParty: Boolean(member.isRelatedParty),
    existingActivePrincipal: Number(activeLoanAgg[0]?.activePrincipal ?? 0),
    newLoanPrincipal: parsed.data.requestedAmount,
    totalOwnEquity: prudential.totalOwnEquity,
    liquidCashAndBank: prudential.liquidCashAndBank,
    shortTermSavingsLiability: prudential.shortTermSavingsLiability,
  });

  if (!bmpp.isBmppCompliant) {
    return {
      success: false,
      error: `Pelanggaran BMPP (Pasal 42 & 47 Permenkop 8/2023): Total eksposur pinjaman ${member.name} (Rp${bmpp.projectedLoanBalance.toLocaleString("id-ID")}) melebihi batas maksimum ${bmpp.bmppLimitPercent}% Modal Sendiri KSP (Rp${bmpp.maxAllowedLoanBalance.toLocaleString("id-ID")}).`,
    };
  }

  const today = new Date().toISOString().slice(0, 10);
  const now = new Date();
  const sim = calculateLoanSimulation({
    principal: parsed.data.requestedAmount,
    tenorMonths: parsed.data.tenorMonths,
    annualInterestRate: parsed.data.annualInterestRate,
    interestMethod: parsed.data.interestMethod,
    startDate: today,
  });

  const loanId = `loan-${randomUUID().slice(0, 8)}`;
  const compactMonth = today.slice(0, 7).replace("-", "");
  const transactionCode = `SP${compactMonth}${randomUUID().slice(0, 4).toUpperCase()}`;

  let uploadedKtpKey: string | null = null;
  const rawSupportingDoc = formData.get("supportingDoc");
  if (
    rawSupportingDoc instanceof File &&
    rawSupportingDoc.size > 0 &&
    isObjectStorageConfigured()
  ) {
    try {
      const uploaded = await uploadKspObject({
        folder: "loan-docs",
        file: rawSupportingDoc,
        allowedExtensions: [".pdf", ".jpg", ".jpeg", ".png"],
      });
      uploadedKtpKey = uploaded.key;
    } catch (err) {
      return {
        success: false,
        error:
          err instanceof Error
            ? err.message
            : "Gagal mengunggah lampiran dokumen ke Object Storage.",
      };
    }
  }

  await db.transaction(async (tx) => {
    await tx.insert(loans).values({
      id: loanId,
      transactionCode,
      memberId: member.id,
      requestedAmount: sim.principal,
      approvedAmount: sim.principal,
      tenorMonths: sim.tenorMonths,
      interestMethod: sim.interestMethod,
      annualInterestRate: sim.annualInterestRate,
      adminFee: sim.adminFee,
      riskSavings: sim.riskSavings,
      totalInterest: sim.totalInterest,
      totalPayable: sim.totalPayable,
      monthlyInstallment: sim.monthlyInstallment,
      disbursedAmount: sim.disbursedAmount,
      remainingPrincipal: sim.principal,
      remainingInterest: sim.totalInterest,
      bankName: member.bankName,
      bankAccountNumber: member.bankAccountNumber,
      bankAccountHolder: member.bankAccountHolder || member.name,
      sourceAccount: null,
      transferProofRef: null,
      status: "PENDING_APPROVAL",
      applicationDate: today,
      disbursedDate: null,
      createdBy: session.email,
      reviewedBy: null,
      reviewedAt: null,
      reviewNote: parsed.data.reviewNote || "Pengajuan loket admin (walk-in)",
      createdAt: now,
      updatedAt: now,
    });

    const requiredDocs = ["KTP", "SLIP_GAJI", "BUKU_REKENING", "SURAT_PERNYATAAN_KUASA"] as const;
    await tx.insert(loanDocuments).values(
      requiredDocs.map((docType) => ({
        id: `doc-${randomUUID().slice(0, 8)}`,
        loanId,
        docType,
        fileName:
          docType === "KTP" && uploadedKtpKey
            ? uploadedKtpKey
            : `${docType.toLowerCase()}_${member.nip}_loket.pdf`,
        status: "TERVERIFIKASI",
        uploadedAt: today,
      }))
    );
  });

  await logAudit({
    actorId: session.userId,
    actorEmail: session.email,
    action: "WALKIN_LOAN_CREATED",
    resource: "loans",
    details: {
      loanId,
      transactionCode,
      memberId: member.id,
      requestedAmount: sim.principal,
      tenorMonths: sim.tenorMonths,
      interestMethod: sim.interestMethod,
    },
  });

  revalidatePath("/dashboard/pinjaman");
  revalidatePath("/dashboard/approval/pinjaman");
  revalidatePath("/dashboard");

  return {
    success: true,
    message: `Pengajuan pinjaman loket ${transactionCode} (${member.name}) berhasil dicatat dan masuk antrean Approval Pengurus.`,
  };
}

export async function confirmSettlementPaymentAction(ids: string[]): Promise<LoanActionResult> {
  const session = await requirePermission("loans.confirm");
  const parsed = confirmLoanIdsSchema.safeParse({ ids });
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message ?? "ID pelunasan tidak valid" };
  }

  const now = new Date();
  const today = now.toISOString().slice(0, 10);
  const rows = await db
    .select({ id: loanSettlements.id, loanId: loanSettlements.loanId })
    .from(loanSettlements)
    .where(inArray(loanSettlements.id, parsed.data.ids));

  const targetLoanIds = Array.from(new Set(rows.map((st) => st.loanId)));

  await db.transaction(async (tx) => {
    await tx
      .update(loanSettlements)
      .set({
        paymentStatus: "CONFIRMED",
        confirmedBy: session.name,
        confirmedAt: now,
        updatedAt: now,
      })
      .where(inArray(loanSettlements.id, parsed.data.ids));

    if (targetLoanIds.length > 0) {
      await tx
        .update(loans)
        .set({
          status: "PAID_OFF",
          remainingPrincipal: 0,
          remainingInterest: 0,
          updatedAt: now,
        })
        .where(inArray(loans.id, targetLoanIds));

      await tx
        .update(loanInstallments)
        .set({
          status: "CONFIRMED",
          paidDate: today,
          confirmedBy: session.name,
          confirmedAt: now,
          updatedAt: now,
        })
        .where(
          and(
            inArray(loanInstallments.loanId, targetLoanIds),
            ne(loanInstallments.status, "CONFIRMED")
          )
        );
    }
  });

  await logAudit({
    actorId: session.userId,
    actorEmail: session.email,
    action: "SETTLEMENT_PAYMENT_CONFIRMED",
    resource: "loan_settlements",
    details: { count: rows.length, ids: parsed.data.ids },
  });

  await syncAllKspTransactionsToJournal(session.name);

  revalidatePath("/dashboard/pinjaman/pelunasan");
  revalidatePath("/dashboard/pinjaman");
  revalidatePath("/dashboard/pinjaman/cicilan");
  revalidatePath("/dashboard/pinjaman/buku-hutang");
  revalidatePath("/dashboard/akuntansi/jurnal");
  revalidatePath("/dashboard/akuntansi/ar-pinjaman");
  return {
    success: true,
    message: "Pembayaran pelunasan berhasil dikonfirmasi & otomatis dijurnal.",
  };
}
