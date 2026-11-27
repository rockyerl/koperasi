"use server";

import { randomUUID } from "crypto";
import { revalidatePath } from "next/cache";
import { and, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  loans,
  loanInstallments,
  members,
  savingsTransactions,
  withdrawalRequests,
  loanSettlements,
} from "@/db/schema";
import { requirePermission } from "@/lib/auth/context";
import { logAudit } from "@/lib/audit";
import {
  calculateLoanSimulation,
  calculateEarlySettlement,
  evaluateBmppAndLiquidity,
  type LoanInterestMethod,
} from "@/features/loans/calculations";
import { syncAllKspTransactionsToJournal } from "@/features/accounting/auto-journal";
import { getKspPrudentialMetrics } from "@/features/accounting/service";
import { isObjectStorageConfigured, uploadKspObject } from "@/lib/storage";
import {
  createWithdrawalRequestSchema,
  reviseLoanSchema,
  uploadLoanTransferSchema,
  uploadWithdrawalTransferSchema,
  reviseSettlementSchema,
  editSettlementTotalSchema,
} from "./dto";

export interface ApprovalActionResult {
  success: boolean;
  message?: string;
  error?: string;
}

// ---------------------------------------------------------------------------
// 1. Approval Pinjaman (Approve, Reject, Revisi Nominal + Simulasi, Upload Bukti Transfer)
// ---------------------------------------------------------------------------
export async function decideLoanApprovalAction(
  loanId: string,
  decision: "APPROVED" | "REJECTED",
  note?: string
): Promise<ApprovalActionResult> {
  const session = await requirePermission("approvals.loans");
  const [loan] = await db.select().from(loans).where(eq(loans.id, loanId)).limit(1);
  if (!loan) return { success: false, error: "Pengajuan pinjaman tidak ditemukan." };

  if (decision === "APPROVED") {
    if (loan.createdBy && loan.createdBy === session.email) {
      return {
        success: false,
        error:
          "Pengendalian Internal (Maker-Checker): Petugas penginput tidak diperkenankan menyetujui pengajuannya sendiri.",
      };
    }

    const [[member], activeLoanAgg, prudential] = await Promise.all([
      db.select().from(members).where(eq(members.id, loan.memberId)).limit(1),
      db
        .select({
          activePrincipal: sql<number>`coalesce(sum(${loans.remainingPrincipal}), 0)`,
        })
        .from(loans)
        .where(
          and(eq(loans.memberId, loan.memberId), inArray(loans.status, ["ACTIVE", "DISBURSED"]))
        ),
      getKspPrudentialMetrics(),
    ]);

    const bmpp = evaluateBmppAndLiquidity({
      isRelatedParty: Boolean(member?.isRelatedParty),
      existingActivePrincipal: Number(activeLoanAgg[0]?.activePrincipal ?? 0),
      newLoanPrincipal: loan.approvedAmount,
      totalOwnEquity: prudential.totalOwnEquity,
      liquidCashAndBank: prudential.liquidCashAndBank,
      shortTermSavingsLiability: prudential.shortTermSavingsLiability,
    });

    if (!bmpp.isBmppCompliant) {
      return {
        success: false,
        error: `Persetujuan ditolak (Pasal 42 & 47 Permenkop 8/2023): Saldo pinjaman melebihi batas BMPP ${bmpp.bmppLimitPercent}% Modal Sendiri (Maks. Rp${bmpp.maxAllowedLoanBalance.toLocaleString("id-ID")}). Silakan gunakan tombol Revisi Nominal.`,
      };
    }
    if (!bmpp.hasSufficientCash) {
      return {
        success: false,
        error: `Persetujuan ditahan (Pasal 27 ayat 1 Permenkop 8/2023): Saldo Kas & Bank likuid (Rp${bmpp.liquidCashAndBank.toLocaleString("id-ID")}) tidak mencukupi untuk plafon ini.`,
      };
    }
  }

  const now = new Date();
  await db
    .update(loans)
    .set({
      status: decision,
      reviewedBy: session.name,
      reviewedAt: now,
      reviewNote:
        note ?? (decision === "APPROVED" ? "Disetujui pengurus KSP" : "Pengajuan ditolak"),
      updatedAt: now,
    })
    .where(eq(loans.id, loanId));

  await logAudit({
    actorId: session.userId,
    actorEmail: session.email,
    action: decision === "APPROVED" ? "LOAN_APPROVED" : "LOAN_REJECTED",
    resource: "loans",
    details: { loanId, transactionCode: loan.transactionCode, decision, note },
  });

  revalidatePath("/dashboard/approval/pinjaman");
  revalidatePath("/dashboard/pinjaman");
  revalidatePath("/dashboard");
  return {
    success: true,
    message:
      decision === "APPROVED"
        ? "Pengajuan pinjaman disetujui. Silakan upload bukti transfer pencairan."
        : "Pengajuan pinjaman ditolak.",
  };
}

export async function reviseLoanAmountAction(formData: FormData): Promise<ApprovalActionResult> {
  const session = await requirePermission("approvals.loans");
  const parsed = reviseLoanSchema.safeParse({
    loanId: formData.get("loanId")?.toString() ?? "",
    revisedAmount: formData.get("revisedAmount")?.toString() ?? "",
    tenorMonths: formData.get("tenorMonths")?.toString() ?? "",
    interestMethod: formData.get("interestMethod")?.toString() || undefined,
    reviewNote: formData.get("reviewNote")?.toString() ?? "",
  });
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message ?? "Input revisi tidak valid" };
  }

  const [loan] = await db.select().from(loans).where(eq(loans.id, parsed.data.loanId)).limit(1);
  if (!loan) return { success: false, error: "Data pinjaman tidak ditemukan." };

  if (loan.createdBy && loan.createdBy === session.email) {
    return {
      success: false,
      error:
        "Pengendalian Internal (Maker-Checker): Petugas penginput tidak diperkenankan merevisi & menyetujui pengajuannya sendiri.",
    };
  }

  const [[member], activeLoanAgg, prudential] = await Promise.all([
    db.select().from(members).where(eq(members.id, loan.memberId)).limit(1),
    db
      .select({
        activePrincipal: sql<number>`coalesce(sum(${loans.remainingPrincipal}), 0)`,
      })
      .from(loans)
      .where(
        and(eq(loans.memberId, loan.memberId), inArray(loans.status, ["ACTIVE", "DISBURSED"]))
      ),
    getKspPrudentialMetrics(),
  ]);

  const bmpp = evaluateBmppAndLiquidity({
    isRelatedParty: Boolean(member?.isRelatedParty),
    existingActivePrincipal: Number(activeLoanAgg[0]?.activePrincipal ?? 0),
    newLoanPrincipal: parsed.data.revisedAmount,
    totalOwnEquity: prudential.totalOwnEquity,
    liquidCashAndBank: prudential.liquidCashAndBank,
    shortTermSavingsLiability: prudential.shortTermSavingsLiability,
  });

  if (!bmpp.isBmppCompliant) {
    return {
      success: false,
      error: `Revisi melebihi batas BMPP ${bmpp.bmppLimitPercent}% Modal Sendiri sesuai Permenkop 8/2023 (Maks. Rp${bmpp.maxAllowedLoanBalance.toLocaleString("id-ID")}).`,
    };
  }

  const method: LoanInterestMethod =
    parsed.data.interestMethod ?? (loan.interestMethod === "EFEKTIF" ? "EFEKTIF" : "FLAT");

  const sim = calculateLoanSimulation({
    principal: parsed.data.revisedAmount,
    tenorMonths: parsed.data.tenorMonths,
    annualInterestRate: loan.annualInterestRate,
    interestMethod: method,
  });

  const now = new Date();
  await db
    .update(loans)
    .set({
      approvedAmount: sim.principal,
      tenorMonths: sim.tenorMonths,
      interestMethod: sim.interestMethod,
      adminFee: sim.adminFee,
      riskSavings: sim.riskSavings,
      totalInterest: sim.totalInterest,
      totalPayable: sim.totalPayable,
      monthlyInstallment: sim.monthlyInstallment,
      disbursedAmount: sim.disbursedAmount,
      remainingPrincipal: sim.principal,
      remainingInterest: sim.totalInterest,
      status: "APPROVED",
      reviewedBy: session.name,
      reviewedAt: now,
      reviewNote:
        parsed.data.reviewNote ||
        `Nominal direvisi dari ${loan.requestedAmount} menjadi ${sim.principal} (${sim.interestMethod})`,
      updatedAt: now,
    })
    .where(eq(loans.id, loan.id));

  await logAudit({
    actorId: session.userId,
    actorEmail: session.email,
    action: "LOAN_AMOUNT_REVISED",
    resource: "loans",
    details: {
      loanId: loan.id,
      requestedAmount: loan.requestedAmount,
      revisedAmount: sim.principal,
      tenorMonths: sim.tenorMonths,
      interestMethod: sim.interestMethod,
    },
  });

  revalidatePath("/dashboard/approval/pinjaman");
  revalidatePath("/dashboard/pinjaman");
  return {
    success: true,
    message: "Revisi nominal pinjaman & simulasi cicilan berhasil disimpan dan disetujui.",
  };
}

export async function uploadLoanTransferProofAction(
  formData: FormData
): Promise<ApprovalActionResult> {
  const session = await requirePermission("approvals.loans");
  const rawFile = formData.get("proofFile");
  const fallbackRef =
    rawFile instanceof File && rawFile.size > 0
      ? rawFile.name
      : (formData.get("transferProofRef")?.toString() ?? "");

  const parsed = uploadLoanTransferSchema.safeParse({
    loanId: formData.get("loanId")?.toString() ?? "",
    sourceAccount: formData.get("sourceAccount")?.toString() ?? "",
    transferProofRef: fallbackRef,
  });
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message ?? "Data bukti transfer tidak lengkap",
    };
  }

  let storedProofRef = parsed.data.transferProofRef;
  if (rawFile instanceof File && rawFile.size > 0 && isObjectStorageConfigured()) {
    try {
      const uploaded = await uploadKspObject({
        folder: "loan-proofs",
        file: rawFile,
        allowedExtensions: [".pdf", ".jpg", ".jpeg", ".png"],
      });
      storedProofRef = uploaded.key;
    } catch (err) {
      return {
        success: false,
        error: err instanceof Error ? err.message : "Gagal mengunggah bukti ke Object Storage.",
      };
    }
  }

  const [loan] = await db.select().from(loans).where(eq(loans.id, parsed.data.loanId)).limit(1);
  if (!loan) return { success: false, error: "Pinjaman tidak ditemukan." };

  const now = new Date();
  const today = now.toISOString().slice(0, 10);

  await db.transaction(async (tx) => {
    await tx
      .update(loans)
      .set({
        sourceAccount: parsed.data.sourceAccount,
        transferProofRef: storedProofRef,
        disbursedDate: today,
        status: "ACTIVE",
        updatedAt: now,
      })
      .where(eq(loans.id, loan.id));

    // Generate full 1..tenorMonths installment schedule atomically in a single O(T) batch insert
    const existingInst = await tx
      .select({ id: loanInstallments.id })
      .from(loanInstallments)
      .where(eq(loanInstallments.loanId, loan.id))
      .limit(1);

    if (existingInst.length === 0) {
      const sim = calculateLoanSimulation({
        principal: loan.approvedAmount,
        tenorMonths: loan.tenorMonths,
        annualInterestRate: loan.annualInterestRate,
        interestMethod: loan.interestMethod === "EFEKTIF" ? "EFEKTIF" : "FLAT",
        startDate: today,
      });
      const toInsert = sim.schedule.map((s) => ({
        id: `inst-${randomUUID().slice(0, 8)}`,
        loanId: loan.id,
        memberId: loan.memberId,
        installmentNumber: s.period,
        paymentMethod: "REGULAR",
        principalAmount: s.principal,
        interestAmount: s.interest,
        totalAmount: s.total,
        dueDate: s.dueDate,
        paidDate: null,
        status: "UNPAID",
        confirmedBy: null,
        confirmedAt: null,
        createdAt: now,
        updatedAt: now,
      }));
      if (toInsert.length > 0) {
        await tx.insert(loanInstallments).values(toInsert);
      }
    }
  });

  await logAudit({
    actorId: session.userId,
    actorEmail: session.email,
    action: "LOAN_DISBURSED_PROOF_UPLOADED",
    resource: "loans",
    details: {
      loanId: loan.id,
      tenorMonths: loan.tenorMonths,
      sourceAccount: parsed.data.sourceAccount,
      transferProofRef: parsed.data.transferProofRef,
    },
  });

  await syncAllKspTransactionsToJournal(session.name);

  revalidatePath("/dashboard/approval/pinjaman");
  revalidatePath("/dashboard/pinjaman");
  revalidatePath("/dashboard/pinjaman/cicilan");
  revalidatePath("/dashboard/pinjaman/buku-hutang");
  revalidatePath("/dashboard/akuntansi/jurnal");
  revalidatePath("/dashboard/akuntansi/ar-pinjaman");
  return {
    success: true,
    message: `Bukti transfer berhasil diunggah, ${loan.tenorMonths} jadwal angsuran terbentuk & otomatis dijurnal.`,
  };
}

// ---------------------------------------------------------------------------
// 2. Approval Penarikan, Input Penarikan Loket (DEC-KSP-03 Guard) & Upload Bukti
// ---------------------------------------------------------------------------
export async function createWalkInWithdrawalAction(
  formData: FormData
): Promise<ApprovalActionResult> {
  const session = await requirePermission("approvals.withdrawals");
  const parsed = createWithdrawalRequestSchema.safeParse({
    memberId: formData.get("memberId")?.toString() ?? "",
    savingsType: formData.get("savingsType")?.toString() ?? "SUKARELA",
    amount: formData.get("amount")?.toString() ?? "0",
  });

  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message ?? "Input pengajuan penarikan tidak valid",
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

  // DEC-KSP-03: Lock Simpanan Pokok & Wajib while member is AKTIF
  if (
    member.status === "AKTIF" &&
    (parsed.data.savingsType === "POKOK" || parsed.data.savingsType === "WAJIB")
  ) {
    return {
      success: false,
      error:
        "Sesuai kebijakan KSP (Permenkop 8/2023), Simpanan Pokok dan Simpanan Wajib dikunci selama anggota Aktif. Gunakan fitur Settlement Anggota Keluar pada menu Anggota bila resign/pensiun.",
    };
  }

  // Verify available balance in O(1) SQLite aggregate via idx_savings_member_status
  const targetTypes =
    parsed.data.savingsType === "SUKARELA"
      ? ["SUKARELA_PAYROLL", "SUKARELA_TRANSFER"]
      : [parsed.data.savingsType];

  const [savAggRows, pendingWdRows] = await Promise.all([
    db
      .select({
        netBalance: sql<number>`coalesce(sum(case when ${savingsTransactions.direction} = 'SETORAN' then ${savingsTransactions.amount} else -${savingsTransactions.amount} end), 0)`,
      })
      .from(savingsTransactions)
      .where(
        and(
          eq(savingsTransactions.memberId, member.id),
          eq(savingsTransactions.status, "CONFIRMED"),
          inArray(savingsTransactions.type, targetTypes)
        )
      ),
    db
      .select({
        reserved: sql<number>`coalesce(sum(${withdrawalRequests.amount}), 0)`,
      })
      .from(withdrawalRequests)
      .where(
        and(
          eq(withdrawalRequests.memberId, member.id),
          eq(withdrawalRequests.savingsType, parsed.data.savingsType),
          inArray(withdrawalRequests.status, ["PENDING", "APPROVED"])
        )
      ),
  ]);

  const netConfirmed = Number(savAggRows[0]?.netBalance ?? 0);
  const reserved = Number(pendingWdRows[0]?.reserved ?? 0);
  const available = Math.max(0, netConfirmed - reserved);

  if (parsed.data.amount > available) {
    return {
      success: false,
      error: `Saldo ${parsed.data.savingsType} tersedia milik ${member.name} tidak mencukupi (tersedia Rp${available.toLocaleString("id-ID")}).`,
    };
  }

  const now = new Date();
  const today = now.toISOString().slice(0, 10);
  const id = `wd-${randomUUID().slice(0, 8)}`;
  const batchCode = `GRP${today.replaceAll("-", "")}`;

  await db.insert(withdrawalRequests).values({
    id,
    memberId: member.id,
    savingsType: parsed.data.savingsType,
    amount: parsed.data.amount,
    bankName: member.bankName,
    bankAccountNumber: member.bankAccountNumber,
    bankAccountHolder: member.bankAccountHolder || member.name,
    transferProofRef: null,
    batchCode,
    requestDate: today,
    status: "PENDING",
    createdBy: session.email,
    reviewedBy: null,
    reviewedAt: null,
    createdAt: now,
    updatedAt: now,
  });

  await logAudit({
    actorId: session.userId,
    actorEmail: session.email,
    action: "WALKIN_WITHDRAWAL_CREATED",
    resource: "withdrawal_requests",
    details: {
      id,
      memberId: member.id,
      savingsType: parsed.data.savingsType,
      amount: parsed.data.amount,
    },
  });

  revalidatePath("/dashboard/approval/penarikan");
  revalidatePath("/dashboard/akuntansi/ap-simpanan");
  revalidatePath("/dashboard");

  return {
    success: true,
    message: `Pengajuan penarikan ${parsed.data.savingsType} atas nama ${member.name} berhasil dibuat.`,
  };
}

export async function decideWithdrawalAction(
  withdrawalId: string,
  decision: "APPROVED" | "REJECTED"
): Promise<ApprovalActionResult> {
  const session = await requirePermission("approvals.withdrawals");
  const [wd] = await db
    .select()
    .from(withdrawalRequests)
    .where(eq(withdrawalRequests.id, withdrawalId))
    .limit(1);

  if (!wd) {
    return { success: false, error: "Pengajuan penarikan tidak ditemukan." };
  }

  if (decision === "APPROVED" && wd.createdBy && wd.createdBy === session.email) {
    return {
      success: false,
      error:
        "Pengendalian Internal (Maker-Checker): Petugas penginput tidak diperkenankan menyetujui penarikan yang diinputnya sendiri.",
    };
  }

  if (decision === "APPROVED" && (wd.savingsType === "POKOK" || wd.savingsType === "WAJIB")) {
    const [member] = await db.select().from(members).where(eq(members.id, wd.memberId)).limit(1);
    if (member && member.status === "AKTIF") {
      return {
        success: false,
        error:
          "Penarikan Simpanan Pokok/Wajib ditolak karena anggota masih berstatus Aktif (DEC-KSP-03).",
      };
    }
  }

  const now = new Date();
  await db
    .update(withdrawalRequests)
    .set({
      status: decision,
      reviewedBy: session.name,
      reviewedAt: now,
      updatedAt: now,
    })
    .where(eq(withdrawalRequests.id, withdrawalId));

  await logAudit({
    actorId: session.userId,
    actorEmail: session.email,
    action: decision === "APPROVED" ? "WITHDRAWAL_APPROVED" : "WITHDRAWAL_REJECTED",
    resource: "withdrawal_requests",
    details: { withdrawalId, decision },
  });

  revalidatePath("/dashboard/approval/penarikan");
  revalidatePath("/dashboard");
  return {
    success: true,
    message:
      decision === "APPROVED"
        ? "Pengajuan penarikan disetujui. Siap untuk pencairan/export bank."
        : "Pengajuan penarikan ditolak.",
  };
}

export async function uploadWithdrawalTransferProofAction(
  formData: FormData
): Promise<ApprovalActionResult> {
  const session = await requirePermission("approvals.withdrawals");
  const rawFile = formData.get("proofFile");
  const fallbackRef =
    rawFile instanceof File && rawFile.size > 0
      ? rawFile.name
      : (formData.get("transferProofRef")?.toString() ?? "");

  const parsed = uploadWithdrawalTransferSchema.safeParse({
    withdrawalId: formData.get("withdrawalId")?.toString() ?? "",
    transferProofRef: fallbackRef,
  });
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message ?? "Bukti transfer wajib diisi",
    };
  }

  let storedProofRef = parsed.data.transferProofRef;
  if (rawFile instanceof File && rawFile.size > 0 && isObjectStorageConfigured()) {
    try {
      const uploaded = await uploadKspObject({
        folder: "withdrawal-proofs",
        file: rawFile,
        allowedExtensions: [".pdf", ".jpg", ".jpeg", ".png"],
      });
      storedProofRef = uploaded.key;
    } catch (err) {
      return {
        success: false,
        error: err instanceof Error ? err.message : "Gagal mengunggah bukti ke Object Storage.",
      };
    }
  }

  const [wd] = await db
    .select()
    .from(withdrawalRequests)
    .where(eq(withdrawalRequests.id, parsed.data.withdrawalId))
    .limit(1);

  if (!wd) {
    return { success: false, error: "Data penarikan tidak ditemukan." };
  }

  const now = new Date();
  const today = now.toISOString().slice(0, 10);

  await db.transaction(async (tx) => {
    await tx
      .update(withdrawalRequests)
      .set({
        transferProofRef: storedProofRef,
        status: "DISBURSED",
        reviewedBy: session.name,
        reviewedAt: now,
        updatedAt: now,
      })
      .where(eq(withdrawalRequests.id, parsed.data.withdrawalId));

    // Also record passbook PENARIKAN row so Buku Tabungan & AP Simpanan stay strictly synchronized
    const txType = wd.savingsType === "SUKARELA" ? "SUKARELA_TRANSFER" : wd.savingsType;
    await tx
      .insert(savingsTransactions)
      .values({
        id: `sav-wd-${wd.id}`,
        memberId: wd.memberId,
        type: txType,
        direction: "PENARIKAN",
        amount: wd.amount,
        balanceAfter: 0,
        transactionDate: today,
        periodMonth: today.slice(0, 7),
        status: "CONFIRMED",
        confirmedBy: session.name,
        confirmedAt: now,
        notes: `Pencairan penarikan (${parsed.data.transferProofRef})`,
        createdAt: now,
        updatedAt: now,
      })
      .onConflictDoNothing();
  });

  await logAudit({
    actorId: session.userId,
    actorEmail: session.email,
    action: "WITHDRAWAL_DISBURSED",
    resource: "withdrawal_requests",
    details: parsed.data,
  });

  await syncAllKspTransactionsToJournal(session.name);

  revalidatePath("/dashboard/approval/penarikan");
  revalidatePath("/dashboard/simpanan/buku-tabungan");
  revalidatePath("/dashboard/simpanan/sukarela");
  revalidatePath("/dashboard/akuntansi/jurnal");
  revalidatePath("/dashboard/akuntansi/ap-simpanan");
  return {
    success: true,
    message: "Bukti transfer pencairan penarikan berhasil diunggah & otomatis dijurnal.",
  };
}

// ---------------------------------------------------------------------------
// 3. Approval Pelunasan (Approve, Sunting Total, Revisi Pelunasan Dipercepat 3%)
// ---------------------------------------------------------------------------
export async function approveSettlementRequestAction(
  settlementId: string,
  decision: "APPROVED" | "REJECTED"
): Promise<ApprovalActionResult> {
  const session = await requirePermission("approvals.settlements");
  const now = new Date();
  await db
    .update(loanSettlements)
    .set({
      approvalStatus: decision,
      approvedBy: session.name,
      approvedAt: now,
      updatedAt: now,
    })
    .where(eq(loanSettlements.id, settlementId));

  await logAudit({
    actorId: session.userId,
    actorEmail: session.email,
    action: decision === "APPROVED" ? "SETTLEMENT_APPROVED" : "SETTLEMENT_REJECTED",
    resource: "loan_settlements",
    details: { settlementId, decision },
  });

  revalidatePath("/dashboard/approval/pelunasan");
  revalidatePath("/dashboard/pinjaman/pelunasan");
  revalidatePath("/dashboard");
  return {
    success: true,
    message:
      decision === "APPROVED"
        ? "Pengajuan pelunasan berhasil disetujui (Approved)."
        : "Pengajuan pelunasan ditolak.",
  };
}

export async function editSettlementTotalAction(formData: FormData): Promise<ApprovalActionResult> {
  const session = await requirePermission("approvals.settlements");
  const parsed = editSettlementTotalSchema.safeParse({
    settlementId: formData.get("settlementId")?.toString() ?? "",
    totalPayment: formData.get("totalPayment")?.toString() ?? "",
  });
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message ?? "Nominal tidak valid" };
  }

  await db
    .update(loanSettlements)
    .set({
      totalPayment: parsed.data.totalPayment,
      updatedAt: new Date(),
    })
    .where(eq(loanSettlements.id, parsed.data.settlementId));

  await logAudit({
    actorId: session.userId,
    actorEmail: session.email,
    action: "SETTLEMENT_TOTAL_EDITED",
    resource: "loan_settlements",
    details: parsed.data,
  });

  revalidatePath("/dashboard/approval/pelunasan");
  revalidatePath("/dashboard/pinjaman/pelunasan");
  return { success: true, message: "Total pelunasan berhasil disunting." };
}

export async function reviseEarlySettlementAction(
  formData: FormData
): Promise<ApprovalActionResult> {
  const session = await requirePermission("approvals.settlements");
  const parsed = reviseSettlementSchema.safeParse({
    settlementId: formData.get("settlementId")?.toString() ?? "",
    remainingAmount: formData.get("remainingAmount")?.toString() ?? "",
    penaltyRate: formData.get("penaltyRate")?.toString() ?? "3",
    periodRange: formData.get("periodRange")?.toString() ?? "",
  });
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message ?? "Data revisi tidak valid" };
  }

  const calc = calculateEarlySettlement({
    remainingAmount: parsed.data.remainingAmount,
    penaltyRate: parsed.data.penaltyRate,
  });

  await db
    .update(loanSettlements)
    .set({
      periodRange: parsed.data.periodRange,
      remainingAmount: calc.remainingAmount,
      penaltyRate: calc.penaltyRate,
      penaltyAmount: calc.penaltyAmount,
      totalPayment: calc.totalPayment,
      updatedAt: new Date(),
    })
    .where(eq(loanSettlements.id, parsed.data.settlementId));

  await logAudit({
    actorId: session.userId,
    actorEmail: session.email,
    action: "SETTLEMENT_REVISED",
    resource: "loan_settlements",
    details: { settlementId: parsed.data.settlementId, ...calc },
  });

  revalidatePath("/dashboard/approval/pelunasan");
  revalidatePath("/dashboard/pinjaman/pelunasan");
  return { success: true, message: "Revisi pelunasan dipercepat & penalti berhasil disimpan." };
}
