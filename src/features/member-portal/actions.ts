"use server";

import { randomUUID } from "crypto";
import { revalidatePath } from "next/cache";
import { and, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  interestSettings,
  loanDocuments,
  loanSettlements,
  loans,
  memberBankAccounts,
  memberDocuments,
  members,
  savingsTransactions,
  users,
  withdrawalRequests,
} from "@/db/schema";
import { requireMemberSession } from "@/lib/auth/context";
import { hashPassword, verifyPassword } from "@/lib/auth/password";
import { logAudit } from "@/lib/audit";
import { isObjectStorageConfigured, sanitizeStorageFileName, uploadKspObject } from "@/lib/storage";
import { isSafeDocumentExtension } from "@/lib/utils";
import { getKspPrudentialMetrics } from "@/features/accounting/service";
import {
  calculateEarlySettlement,
  calculateLoanSimulation,
  evaluateBmppAndLiquidity,
} from "@/features/loans/calculations";
import {
  addMemberBankAccountSchema,
  changeMemberPasswordSchema,
  memberEarlySettlementSchema,
  memberLoanApplicationSchema,
  memberSavingsDepositSchema,
  memberWithdrawalRequestSchema,
  setupOrChangePinSchema,
  updateMemberPersonalProfileSchema,
} from "./dto";

export interface MemberPortalActionResult {
  success: boolean;
  message?: string;
  error?: string;
}

const ALLOWED_PROOF_EXTENSIONS = [".jpg", ".jpeg", ".png", ".pdf"];

async function verifyMemberPin(
  memberPinHash: string | null,
  rawPin: string
): Promise<string | null> {
  if (!memberPinHash) {
    return "PIN transaksi 6 digit belum diatur. Silakan atur PIN terlebih dahulu di menu Akun > Pengaturan PIN.";
  }
  const ok = await verifyPassword(rawPin, memberPinHash);
  if (!ok) {
    return "PIN transaksi 6 digit yang Anda masukkan salah.";
  }
  return null;
}

async function resolveSelectedMemberBank(
  memberId: string,
  bankAccountId: string,
  fallbackMember: typeof members.$inferSelect
): Promise<{ bankName: string; accountNumber: string; accountHolder: string } | null> {
  if (bankAccountId === "master-primary" && fallbackMember.bankAccountNumber) {
    return {
      bankName: fallbackMember.bankName,
      accountNumber: fallbackMember.bankAccountNumber,
      accountHolder: fallbackMember.bankAccountHolder || fallbackMember.name,
    };
  }

  const [bank] = await db
    .select()
    .from(memberBankAccounts)
    .where(and(eq(memberBankAccounts.id, bankAccountId), eq(memberBankAccounts.memberId, memberId)))
    .limit(1);

  if (!bank) return null;
  return {
    bankName: bank.bankName,
    accountNumber: bank.accountNumber,
    accountHolder: bank.accountHolder,
  };
}

// ---------------------------------------------------------------------------
// 1. Tambah Simpanan (Member Self-Service Deposit + Bukti Transfer S3)
// ---------------------------------------------------------------------------
export async function submitMemberSavingsDepositAction(
  formData: FormData
): Promise<MemberPortalActionResult> {
  const session = await requireMemberSession();

  const parsed = memberSavingsDepositSchema.safeParse({
    type: formData.get("type")?.toString() ?? "SUKARELA_TRANSFER",
    amount: formData.get("amount")?.toString() ?? "0",
    consentAccepted: formData.get("consentAccepted") === "true",
    notes: formData.get("notes")?.toString() ?? "",
  });

  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message ?? "Data setoran simpanan belum lengkap.",
    };
  }

  const proofFile = formData.get("proofFile");
  if (!(proofFile instanceof File) || proofFile.size <= 0) {
    return {
      success: false,
      error: "Mohon pilih foto atau berkas bukti transfer terlebih dahulu (Maks. 10 MB).",
    };
  }

  if (!isSafeDocumentExtension(proofFile.name, ALLOWED_PROOF_EXTENSIONS)) {
    return {
      success: false,
      error: "Format bukti transfer harus berupa JPG, PNG, atau PDF.",
    };
  }

  const [member] = await db.select().from(members).where(eq(members.id, session.memberId)).limit(1);

  if (!member || member.status !== "AKTIF") {
    return { success: false, error: "Status keanggotaan Anda tidak aktif." };
  }

  let proofRef = sanitizeStorageFileName(proofFile.name);
  if (isObjectStorageConfigured()) {
    try {
      const uploaded = await uploadKspObject({
        folder: "savings-proofs",
        file: proofFile,
        allowedExtensions: ALLOWED_PROOF_EXTENSIONS,
        ownerPrefix: session.memberId,
      });
      proofRef = uploaded.key;
    } catch (err) {
      return {
        success: false,
        error: err instanceof Error ? err.message : "Gagal mengunggah bukti transfer.",
      };
    }
  }

  const typeGroup =
    parsed.data.type === "SUKARELA_TRANSFER"
      ? ["SUKARELA_PAYROLL", "SUKARELA_TRANSFER"]
      : [parsed.data.type];

  const [balAgg] = await db
    .select({
      net: sql<number>`coalesce(sum(case when ${savingsTransactions.direction} = 'SETORAN' then ${savingsTransactions.amount} else -${savingsTransactions.amount} end), 0)`,
    })
    .from(savingsTransactions)
    .where(
      and(
        eq(savingsTransactions.memberId, session.memberId),
        eq(savingsTransactions.status, "CONFIRMED"),
        inArray(savingsTransactions.type, typeGroup)
      )
    );

  const now = new Date();
  const today = now.toISOString().slice(0, 10);
  const txId = `sav-pwa-${randomUUID().slice(0, 8)}`;

  await db.transaction(async (tx) => {
    await tx.insert(savingsTransactions).values({
      id: txId,
      memberId: session.memberId,
      type: parsed.data.type,
      direction: "SETORAN",
      amount: parsed.data.amount,
      balanceAfter: Number(balAgg?.net ?? 0) + parsed.data.amount,
      transactionDate: today,
      periodMonth: today.slice(0, 7),
      status: "PENDING",
      transferProofRef: proofRef,
      notes: parsed.data.notes || "Setoran simpanan mandiri via Aplikasi Mobile PWA",
      createdAt: now,
      updatedAt: now,
    });

    if (!member.pdpConsentAt) {
      await tx
        .update(members)
        .set({ pdpConsentAt: now, updatedAt: now })
        .where(eq(members.id, session.memberId));
    }
  });

  await logAudit({
    actorId: session.userId,
    actorEmail: session.email,
    action: "MEMBER_PWA_SAVINGS_DEPOSIT_SUBMITTED",
    resource: "savings_transactions",
    details: {
      txId,
      memberId: session.memberId,
      type: parsed.data.type,
      amount: parsed.data.amount,
    },
  });

  revalidatePath("/anggota");
  revalidatePath("/anggota/simpanan");
  revalidatePath("/anggota/riwayat");
  revalidatePath("/dashboard/simpanan/wajib");
  revalidatePath("/dashboard/simpanan/sukarela");

  return {
    success: true,
    message: "Setoran simpanan berhasil dikirim dan sedang diverifikasi oleh Pengurus Koperasi.",
  };
}

// ---------------------------------------------------------------------------
// 2. Tarik Simpanan Sukarela (6-Digit PIN Gate + DEC-KSP-03 Guard)
// ---------------------------------------------------------------------------
export async function submitMemberWithdrawalAction(
  formData: FormData
): Promise<MemberPortalActionResult> {
  const session = await requireMemberSession();

  const parsed = memberWithdrawalRequestSchema.safeParse({
    amount: formData.get("amount")?.toString() ?? "0",
    bankAccountId: formData.get("bankAccountId")?.toString() ?? "",
    pin: formData.get("pin")?.toString() ?? "",
    consentAccepted: formData.get("consentAccepted") === "true",
  });

  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message ?? "Data penarikan simpanan tidak valid.",
    };
  }

  const [member] = await db.select().from(members).where(eq(members.id, session.memberId)).limit(1);

  if (!member || member.status !== "AKTIF") {
    return { success: false, error: "Status keanggotaan tidak aktif." };
  }

  const pinError = await verifyMemberPin(member.pinHash, parsed.data.pin);
  if (pinError) {
    return { success: false, error: pinError };
  }

  const targetBank = await resolveSelectedMemberBank(
    session.memberId,
    parsed.data.bankAccountId,
    member
  );
  if (!targetBank) {
    return { success: false, error: "Rekening bank tujuan tidak ditemukan." };
  }

  const [[sukarelaAgg], [pendingWdAgg]] = await Promise.all([
    db
      .select({
        net: sql<number>`coalesce(sum(case when ${savingsTransactions.direction} = 'SETORAN' then ${savingsTransactions.amount} else -${savingsTransactions.amount} end), 0)`,
      })
      .from(savingsTransactions)
      .where(
        and(
          eq(savingsTransactions.memberId, session.memberId),
          eq(savingsTransactions.status, "CONFIRMED"),
          inArray(savingsTransactions.type, ["SUKARELA_PAYROLL", "SUKARELA_TRANSFER"])
        )
      ),
    db
      .select({
        reserved: sql<number>`coalesce(sum(${withdrawalRequests.amount}), 0)`,
      })
      .from(withdrawalRequests)
      .where(
        and(
          eq(withdrawalRequests.memberId, session.memberId),
          inArray(withdrawalRequests.status, ["PENDING", "APPROVED"])
        )
      ),
  ]);

  const availableSukarela = Math.max(
    0,
    Number(sukarelaAgg?.net ?? 0) - Number(pendingWdAgg?.reserved ?? 0)
  );

  if (parsed.data.amount > availableSukarela) {
    return {
      success: false,
      error: `Saldo Simpanan Sukarela yang dapat ditarik tidak mencukupi (Tersedia: Rp ${availableSukarela.toLocaleString("id-ID")}). Simpanan Pokok dan Wajib hanya dicairkan saat penutupan keanggotaan.`,
    };
  }

  const now = new Date();
  const today = now.toISOString().slice(0, 10);
  const wdId = `wd-pwa-${randomUUID().slice(0, 8)}`;

  await db.insert(withdrawalRequests).values({
    id: wdId,
    memberId: session.memberId,
    savingsType: "SUKARELA",
    amount: parsed.data.amount,
    bankName: targetBank.bankName,
    bankAccountNumber: targetBank.accountNumber,
    bankAccountHolder: targetBank.accountHolder,
    requestDate: today,
    status: "PENDING",
    createdBy: session.email,
    createdAt: now,
    updatedAt: now,
  });

  await logAudit({
    actorId: session.userId,
    actorEmail: session.email,
    action: "MEMBER_PWA_WITHDRAWAL_REQUESTED",
    resource: "withdrawal_requests",
    details: {
      wdId,
      memberId: session.memberId,
      amount: parsed.data.amount,
      bankName: targetBank.bankName,
    },
  });

  revalidatePath("/anggota");
  revalidatePath("/anggota/simpanan");
  revalidatePath("/anggota/riwayat");
  revalidatePath("/dashboard/approval/penarikan");

  return {
    success: true,
    message: "Penarikan simpanan Anda sedang diproses oleh Pengurus Koperasi.",
  };
}

// ---------------------------------------------------------------------------
// 3. Pengajuan Pinjaman Mandiri (6-Digit PIN + DSR 40% + BMPP + S3 Docs)
// ---------------------------------------------------------------------------
export async function submitMemberLoanApplicationAction(
  formData: FormData
): Promise<MemberPortalActionResult> {
  const session = await requireMemberSession();

  const parsed = memberLoanApplicationSchema.safeParse({
    requestedAmount: formData.get("requestedAmount")?.toString() ?? "0",
    tenorMonths: formData.get("tenorMonths")?.toString() ?? "12",
    bankAccountId: formData.get("bankAccountId")?.toString() ?? "",
    purpose: formData.get("purpose")?.toString() ?? "",
    pin: formData.get("pin")?.toString() ?? "",
    consentAccepted: formData.get("consentAccepted") === "true",
  });

  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message ?? "Form pengajuan pinjaman belum valid.",
    };
  }

  const [member] = await db.select().from(members).where(eq(members.id, session.memberId)).limit(1);

  if (!member || member.status !== "AKTIF") {
    return { success: false, error: "Status keanggotaan Anda tidak aktif." };
  }

  const pinError = await verifyMemberPin(member.pinHash, parsed.data.pin);
  if (pinError) {
    return { success: false, error: pinError };
  }

  const targetBank = await resolveSelectedMemberBank(
    session.memberId,
    parsed.data.bankAccountId,
    member
  );
  if (!targetBank) {
    return { success: false, error: "Rekening bank pencairan tidak ditemukan." };
  }

  const [[loanRateRow], existingLoans, prudential] = await Promise.all([
    db.select().from(interestSettings).where(eq(interestSettings.category, "PINJAMAN")).limit(1),
    db
      .select()
      .from(loans)
      .where(
        and(
          eq(loans.memberId, session.memberId),
          inArray(loans.status, ["PENDING_APPROVAL", "APPROVED", "DISBURSED", "ACTIVE"])
        )
      ),
    getKspPrudentialMetrics(),
  ]);

  if (existingLoans.some((l) => l.status === "PENDING_APPROVAL")) {
    return {
      success: false,
      error: "Anda masih memiliki pengajuan pinjaman yang sedang menunggu persetujuan Pengurus.",
    };
  }

  const annualRate = Math.min(24, loanRateRow?.ratePercent ?? 10.0);
  const interestMethod = loanRateRow?.interestType === "EFEKTIF" ? "EFEKTIF" : "FLAT";
  const today = new Date().toISOString().slice(0, 10);

  const sim = calculateLoanSimulation({
    principal: parsed.data.requestedAmount,
    tenorMonths: parsed.data.tenorMonths,
    annualInterestRate: annualRate,
    interestMethod,
    startDate: today,
  });

  // DSR 40% salary guard
  const existingMonthlyInstallment = existingLoans
    .filter((l) => l.status === "ACTIVE" || l.status === "DISBURSED")
    .reduce((sum, l) => sum + l.monthlyInstallment, 0);
  const maxAllowedInstallment = Math.floor(member.monthlySalary * 0.4);

  if (existingMonthlyInstallment + sim.monthlyInstallment > maxAllowedInstallment) {
    return {
      success: false,
      error: `Batas kemampuan angsuran (DSR 40% gaji: Rp ${maxAllowedInstallment.toLocaleString("id-ID")}/bln) terlampaui. Angsuran baru Rp ${sim.monthlyInstallment.toLocaleString("id-ID")}/bln; silakan kecilkan nominal atau perpanjang tenor.`,
    };
  }

  // BMPP concentration guard (Permenkop UKM No. 8/2023)
  const existingActivePrincipal = existingLoans
    .filter((l) => l.status === "ACTIVE" || l.status === "DISBURSED")
    .reduce((sum, l) => sum + l.remainingPrincipal, 0);

  const bmpp = evaluateBmppAndLiquidity({
    isRelatedParty: Boolean(member.isRelatedParty),
    existingActivePrincipal,
    newLoanPrincipal: sim.principal,
    totalOwnEquity: prudential.totalOwnEquity,
    liquidCashAndBank: prudential.liquidCashAndBank,
    shortTermSavingsLiability: prudential.shortTermSavingsLiability,
  });

  if (!bmpp.isBmppCompliant) {
    return {
      success: false,
      error: `Pengajuan melebihi batas BMPP Koperasi (${bmpp.bmppLimitPercent}% Modal Sendiri, maks. Rp ${bmpp.maxAllowedLoanBalance.toLocaleString("id-ID")}).`,
    };
  }

  // Optional supporting document upload (Slip Gaji / KTP)
  const uploadedDocs: { docType: string; fileName: string }[] = [];
  const docInputs: { field: string; docType: string }[] = [
    { field: "ktpFile", docType: "KTP" },
    { field: "salarySlipFile", docType: "SLIP_GAJI" },
  ];

  for (const item of docInputs) {
    const f = formData.get(item.field);
    if (f instanceof File && f.size > 0) {
      if (!isSafeDocumentExtension(f.name, ALLOWED_PROOF_EXTENSIONS)) {
        return {
          success: false,
          error: `Format dokumen ${item.docType} harus berupa PDF, JPG, atau PNG.`,
        };
      }
      if (isObjectStorageConfigured()) {
        try {
          const up = await uploadKspObject({
            folder: "loan-docs",
            file: f,
            allowedExtensions: ALLOWED_PROOF_EXTENSIONS,
            ownerPrefix: session.memberId,
          });
          uploadedDocs.push({ docType: item.docType, fileName: up.key });
        } catch (err) {
          return {
            success: false,
            error: err instanceof Error ? err.message : "Gagal mengunggah dokumen pengajuan.",
          };
        }
      } else {
        uploadedDocs.push({ docType: item.docType, fileName: sanitizeStorageFileName(f.name) });
      }
    }
  }

  const now = new Date();
  const loanId = `ln-pwa-${randomUUID().slice(0, 8)}`;
  const txCode = `PJ-${today.slice(0, 4)}-${Math.floor(1000 + Math.random() * 9000)}`;

  await db.transaction(async (tx) => {
    await tx.insert(loans).values({
      id: loanId,
      transactionCode: txCode,
      memberId: session.memberId,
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
      bankName: targetBank.bankName,
      bankAccountNumber: targetBank.accountNumber,
      bankAccountHolder: targetBank.accountHolder,
      status: "PENDING_APPROVAL",
      applicationDate: today,
      createdBy: session.email,
      reviewNote: `Tujuan: ${parsed.data.purpose}`,
      createdAt: now,
      updatedAt: now,
    });

    for (const d of uploadedDocs) {
      await tx.insert(loanDocuments).values({
        id: `ldoc-${randomUUID().slice(0, 8)}`,
        loanId,
        docType: d.docType,
        fileName: d.fileName,
        status: "MENUNGGU",
        uploadedAt: today,
      });
    }
  });

  await logAudit({
    actorId: session.userId,
    actorEmail: session.email,
    action: "MEMBER_PWA_LOAN_SUBMITTED",
    resource: "loans",
    details: {
      loanId,
      transactionCode: txCode,
      memberId: session.memberId,
      requestedAmount: sim.principal,
      tenorMonths: sim.tenorMonths,
    },
  });

  revalidatePath("/anggota");
  revalidatePath("/anggota/pinjaman");
  revalidatePath("/anggota/riwayat");
  revalidatePath("/dashboard/approval/pinjaman");
  revalidatePath("/dashboard/pinjaman");

  return {
    success: true,
    message: `Pengajuan pinjaman ${txCode} berhasil dikirim dan sedang ditinjau oleh Pengurus Koperasi.`,
  };
}

// ---------------------------------------------------------------------------
// 4. Pengajuan Pelunasan Dipercepat Mandiri (6-Digit PIN Gate)
// ---------------------------------------------------------------------------
export async function submitMemberEarlySettlementAction(
  formData: FormData
): Promise<MemberPortalActionResult> {
  const session = await requireMemberSession();

  const parsed = memberEarlySettlementSchema.safeParse({
    loanId: formData.get("loanId")?.toString() ?? "",
    bankAccountId: formData.get("bankAccountId")?.toString() ?? "",
    pin: formData.get("pin")?.toString() ?? "",
  });

  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message ?? "Data pengajuan pelunasan tidak valid.",
    };
  }

  const [member] = await db.select().from(members).where(eq(members.id, session.memberId)).limit(1);

  if (!member) {
    return { success: false, error: "Profil anggota tidak ditemukan." };
  }

  const pinError = await verifyMemberPin(member.pinHash, parsed.data.pin);
  if (pinError) {
    return { success: false, error: pinError };
  }

  const [loan] = await db
    .select()
    .from(loans)
    .where(and(eq(loans.id, parsed.data.loanId), eq(loans.memberId, session.memberId)))
    .limit(1);

  if (!loan || (loan.status !== "ACTIVE" && loan.status !== "DISBURSED")) {
    return {
      success: false,
      error: "Pinjaman aktif tidak ditemukan atau sudah lunas.",
    };
  }

  const [existingPending] = await db
    .select()
    .from(loanSettlements)
    .where(and(eq(loanSettlements.loanId, loan.id), eq(loanSettlements.approvalStatus, "PENDING")))
    .limit(1);

  if (existingPending) {
    return {
      success: false,
      error:
        "Pengajuan pelunasan dipercepat untuk pinjaman ini sudah tercatat dan sedang diproses.",
    };
  }

  const targetBank = await resolveSelectedMemberBank(
    session.memberId,
    parsed.data.bankAccountId,
    member
  );
  if (!targetBank) {
    return { success: false, error: "Rekening bank pembayaran tidak ditemukan." };
  }

  const calc = calculateEarlySettlement({
    remainingAmount: loan.remainingPrincipal,
    penaltyRate: 3.0,
  });

  const now = new Date();
  const today = now.toISOString().slice(0, 10);
  const stlId = `stl-pwa-${randomUUID().slice(0, 8)}`;

  await db.insert(loanSettlements).values({
    id: stlId,
    loanId: loan.id,
    memberId: session.memberId,
    settlementType: "SETORAN",
    periodRange: `Sisa Pokok ${loan.transactionCode}`,
    remainingAmount: calc.remainingAmount,
    penaltyRate: calc.penaltyRate,
    penaltyAmount: calc.penaltyAmount,
    totalPayment: calc.totalPayment,
    bankName: targetBank.bankName,
    bankAccountNumber: targetBank.accountNumber,
    bankAccountHolder: targetBank.accountHolder,
    requestDate: today,
    approvalStatus: "PENDING",
    paymentStatus: "PENDING",
    createdAt: now,
    updatedAt: now,
  });

  await logAudit({
    actorId: session.userId,
    actorEmail: session.email,
    action: "MEMBER_PWA_EARLY_SETTLEMENT_REQUESTED",
    resource: "loan_settlements",
    details: { stlId, loanId: loan.id, totalPayment: calc.totalPayment },
  });

  revalidatePath("/anggota");
  revalidatePath("/anggota/pinjaman");
  revalidatePath("/dashboard/approval/pelunasan");
  revalidatePath("/dashboard/pinjaman/pelunasan");

  return {
    success: true,
    message: `Pengajuan pelunasan dipercepat sebesar Rp ${calc.totalPayment.toLocaleString("id-ID")} berhasil dikirim untuk ditinjau Pengurus.`,
  };
}

// ---------------------------------------------------------------------------
// 5. Akun & Data Pribadi Actions (Profil, Bank, Dokumen S3, PIN 6 Digit, Sandi)
// ---------------------------------------------------------------------------
export async function updateMemberPersonalProfileAction(
  formData: FormData
): Promise<MemberPortalActionResult> {
  const session = await requireMemberSession();

  const parsed = updateMemberPersonalProfileSchema.safeParse({
    maritalStatus: formData.get("maritalStatus")?.toString() || "Kawin",
    religion: formData.get("religion")?.toString() || "Islam",
    address: formData.get("address")?.toString() ?? "",
    phone: formData.get("phone")?.toString() ?? "",
  });

  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message ?? "Data pribadi belum valid.",
    };
  }

  const now = new Date();
  await db
    .update(members)
    .set({
      maritalStatus: parsed.data.maritalStatus,
      religion: parsed.data.religion,
      address: parsed.data.address,
      phone: parsed.data.phone,
      updatedAt: now,
    })
    .where(eq(members.id, session.memberId));

  await logAudit({
    actorId: session.userId,
    actorEmail: session.email,
    action: "MEMBER_PWA_PROFILE_UPDATED",
    resource: "members",
    details: { memberId: session.memberId },
  });

  revalidatePath("/anggota/akun");
  revalidatePath("/anggota");
  revalidatePath("/dashboard/master/anggota");

  return {
    success: true,
    message: "Perubahan informasi pribadi berhasil disimpan.",
  };
}

export async function addMemberBankAccountAction(
  formData: FormData
): Promise<MemberPortalActionResult> {
  const session = await requireMemberSession();

  const parsed = addMemberBankAccountSchema.safeParse({
    bankName: formData.get("bankName")?.toString() ?? "",
    accountNumber: formData.get("accountNumber")?.toString() ?? "",
    accountHolder: formData.get("accountHolder")?.toString() ?? "",
  });

  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message ?? "Data rekening bank tidak valid.",
    };
  }

  const existing = await db
    .select()
    .from(memberBankAccounts)
    .where(eq(memberBankAccounts.memberId, session.memberId));

  if (existing.length >= 5) {
    return {
      success: false,
      error: "Maksimal 5 rekening bank terdaftar untuk setiap anggota.",
    };
  }

  const isFirst = existing.length === 0;
  const now = new Date();
  const bankId = `mbank-${randomUUID().slice(0, 8)}`;

  await db.transaction(async (tx) => {
    await tx.insert(memberBankAccounts).values({
      id: bankId,
      memberId: session.memberId,
      bankName: parsed.data.bankName,
      accountNumber: parsed.data.accountNumber,
      accountHolder: parsed.data.accountHolder,
      isPrimary: isFirst,
      createdAt: now,
    });

    if (isFirst) {
      await tx
        .update(members)
        .set({
          bankName: parsed.data.bankName,
          bankAccountNumber: parsed.data.accountNumber,
          bankAccountHolder: parsed.data.accountHolder,
          updatedAt: now,
        })
        .where(eq(members.id, session.memberId));
    }
  });

  await logAudit({
    actorId: session.userId,
    actorEmail: session.email,
    action: "MEMBER_PWA_BANK_ADDED",
    resource: "member_bank_accounts",
    details: { bankId, memberId: session.memberId, bankName: parsed.data.bankName },
  });

  revalidatePath("/anggota/akun");
  revalidatePath("/anggota/simpanan");
  revalidatePath("/anggota/pinjaman");

  return {
    success: true,
    message: "Rekening bank baru berhasil ditambahkan.",
  };
}

export async function deleteMemberBankAccountAction(
  accountId: string
): Promise<MemberPortalActionResult> {
  const session = await requireMemberSession();

  const allBanks = await db
    .select()
    .from(memberBankAccounts)
    .where(eq(memberBankAccounts.memberId, session.memberId));

  if (allBanks.length <= 1) {
    return {
      success: false,
      error: "Minimal 1 rekening bank aktif wajib dipertahankan untuk pencairan koperasi.",
    };
  }

  const target = allBanks.find((b) => b.id === accountId);
  if (!target) {
    return { success: false, error: "Rekening bank tidak ditemukan." };
  }

  await db
    .delete(memberBankAccounts)
    .where(
      and(eq(memberBankAccounts.id, accountId), eq(memberBankAccounts.memberId, session.memberId))
    );

  await logAudit({
    actorId: session.userId,
    actorEmail: session.email,
    action: "MEMBER_PWA_BANK_DELETED",
    resource: "member_bank_accounts",
    details: { accountId, memberId: session.memberId, bankName: target.bankName },
  });

  revalidatePath("/anggota/akun");
  revalidatePath("/anggota/simpanan");
  revalidatePath("/anggota/pinjaman");

  return {
    success: true,
    message: "Rekening bank berhasil dihapus.",
  };
}

export async function uploadMemberSupportingDocAction(
  formData: FormData
): Promise<MemberPortalActionResult> {
  const session = await requireMemberSession();

  const docType = formData.get("docType")?.toString() ?? "KTP";
  const title = formData.get("title")?.toString()?.trim() || `Dokumen ${docType}`;
  const docFile = formData.get("docFile");

  if (!(docFile instanceof File) || docFile.size <= 0) {
    return { success: false, error: "Pilih berkas dokumen terlebih dahulu (Maks. 10 MB)." };
  }

  if (!isSafeDocumentExtension(docFile.name, ALLOWED_PROOF_EXTENSIONS)) {
    return { success: false, error: "Format dokumen wajib PDF, JPG, atau PNG." };
  }

  let objectKey = `uploads/member-docs/${session.memberId}-${sanitizeStorageFileName(docFile.name)}`;
  if (isObjectStorageConfigured()) {
    try {
      const uploaded = await uploadKspObject({
        folder: "member-docs",
        file: docFile,
        allowedExtensions: ALLOWED_PROOF_EXTENSIONS,
        ownerPrefix: session.memberId,
      });
      objectKey = uploaded.key;
    } catch (err) {
      return {
        success: false,
        error: err instanceof Error ? err.message : "Gagal mengunggah dokumen pendukung.",
      };
    }
  }

  const now = new Date();
  const today = now.toISOString().slice(0, 10);
  const docId = `mdoc-${randomUUID().slice(0, 8)}`;

  await db.insert(memberDocuments).values({
    id: docId,
    memberId: session.memberId,
    docType,
    title: title.slice(0, 100),
    objectKey,
    fileName: sanitizeStorageFileName(docFile.name),
    status: "MENUNGGU",
    uploadedAt: today,
    createdAt: now,
  });

  await logAudit({
    actorId: session.userId,
    actorEmail: session.email,
    action: "MEMBER_PWA_DOCUMENT_UPLOADED",
    resource: "member_documents",
    details: { docId, memberId: session.memberId, docType },
  });

  revalidatePath("/anggota/akun");
  return {
    success: true,
    message: "Dokumen pendukung berhasil diunggah.",
  };
}

export async function deleteMemberSupportingDocAction(
  docId: string
): Promise<MemberPortalActionResult> {
  const session = await requireMemberSession();

  await db
    .delete(memberDocuments)
    .where(and(eq(memberDocuments.id, docId), eq(memberDocuments.memberId, session.memberId)));

  revalidatePath("/anggota/akun");
  return {
    success: true,
    message: "Dokumen pendukung berhasil dihapus.",
  };
}

export async function setupOrChangeMemberPinAction(
  formData: FormData
): Promise<MemberPortalActionResult> {
  const session = await requireMemberSession();

  const parsed = setupOrChangePinSchema.safeParse({
    currentCredential: formData.get("currentCredential")?.toString() ?? "",
    newPin: formData.get("newPin")?.toString() ?? "",
    confirmPin: formData.get("confirmPin")?.toString() ?? "",
  });

  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message ?? "Format PIN 6 digit tidak valid.",
    };
  }

  const [[member], [user]] = await Promise.all([
    db.select().from(members).where(eq(members.id, session.memberId)).limit(1),
    db.select().from(users).where(eq(users.id, session.userId)).limit(1),
  ]);

  if (!member || !user) {
    return { success: false, error: "Sesi pengguna tidak ditemukan." };
  }

  let verified = false;
  if (member.pinHash) {
    verified = await verifyPassword(parsed.data.currentCredential, member.pinHash);
  }
  if (!verified) {
    verified = await verifyPassword(parsed.data.currentCredential, user.passwordHash);
  }

  if (!verified) {
    return {
      success: false,
      error: "Verifikasi gagal: PIN lama atau kata sandi akun tidak sesuai.",
    };
  }

  const newPinHash = await hashPassword(parsed.data.newPin);
  await db
    .update(members)
    .set({ pinHash: newPinHash, updatedAt: new Date() })
    .where(eq(members.id, session.memberId));

  await logAudit({
    actorId: session.userId,
    actorEmail: session.email,
    action: "MEMBER_PWA_PIN_UPDATED",
    resource: "members",
    details: { memberId: session.memberId },
  });

  revalidatePath("/anggota/akun");
  revalidatePath("/anggota/simpanan");
  revalidatePath("/anggota/pinjaman");

  return {
    success: true,
    message: "PIN transaksi 6 digit Anda berhasil diperbarui.",
  };
}

export async function changeMemberPasswordAction(
  formData: FormData
): Promise<MemberPortalActionResult> {
  const session = await requireMemberSession();

  const parsed = changeMemberPasswordSchema.safeParse({
    currentPassword: formData.get("currentPassword")?.toString() ?? "",
    newPassword: formData.get("newPassword")?.toString() ?? "",
    confirmPassword: formData.get("confirmPassword")?.toString() ?? "",
  });

  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message ?? "Data perubahan kata sandi tidak valid.",
    };
  }

  const [user] = await db.select().from(users).where(eq(users.id, session.userId)).limit(1);
  if (!user) {
    return { success: false, error: "Akun pengguna tidak ditemukan." };
  }

  const validOld = await verifyPassword(parsed.data.currentPassword, user.passwordHash);
  if (!validOld) {
    return { success: false, error: "Kata sandi saat ini tidak sesuai." };
  }

  const newHash = await hashPassword(parsed.data.newPassword);
  await db
    .update(users)
    .set({ passwordHash: newHash, updatedAt: new Date() })
    .where(eq(users.id, session.userId));

  await logAudit({
    actorId: session.userId,
    actorEmail: session.email,
    action: "MEMBER_PWA_PASSWORD_CHANGED",
    resource: "users",
    details: { userId: session.userId },
  });

  return {
    success: true,
    message: "Kata sandi akun berhasil diperbarui.",
  };
}
