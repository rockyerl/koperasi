"use server";

import { randomUUID } from "crypto";
import { revalidatePath } from "next/cache";
import { and, eq, inArray, ne, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  cooperativeProfile,
  businessUnits,
  subBusinessUnits,
  echelons,
  loanInstallments,
  loans,
  members,
  savingsTransactions,
  withdrawalRequests,
} from "@/db/schema";
import { requirePermission } from "@/lib/auth/context";
import { logAudit } from "@/lib/audit";
import {
  insertBalancedJournalEntry,
  resolveKspCoaMap,
  syncAllKspTransactionsToJournal,
} from "@/features/accounting/auto-journal";
import {
  cooperativeProfileSchema,
  simpleMasterSchema,
  subBusinessUnitSchema,
  echelonSchema,
  memberSchema,
} from "./dto";

export interface MasterActionResult {
  success: boolean;
  message?: string;
  error?: string;
}

// ---------------------------------------------------------------------------
// 1. Profil Koperasi (Single Branch)
// ---------------------------------------------------------------------------
export async function updateCooperativeProfileAction(
  formData: FormData
): Promise<MasterActionResult> {
  const session = await requirePermission("master.org.manage");
  const parsed = cooperativeProfileSchema.safeParse({
    id: formData.get("id")?.toString() || "coop-main",
    code: formData.get("code")?.toString() ?? "",
    name: formData.get("name")?.toString() ?? "",
    bankName: formData.get("bankName")?.toString() ?? "BCA",
    accountNumber: formData.get("accountNumber")?.toString() ?? "",
    address: formData.get("address")?.toString() ?? "",
    phone: formData.get("phone")?.toString() ?? "",
    email: formData.get("email")?.toString() ?? "",
  });

  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message ?? "Input tidak valid" };
  }

  const now = new Date();
  const data = parsed.data;
  await db
    .insert(cooperativeProfile)
    .values({ ...data, updatedAt: now })
    .onConflictDoUpdate({
      target: cooperativeProfile.id,
      set: {
        code: data.code,
        name: data.name,
        bankName: data.bankName,
        accountNumber: data.accountNumber,
        address: data.address,
        phone: data.phone,
        email: data.email,
        updatedAt: now,
      },
    });

  await logAudit({
    actorId: session.userId,
    actorEmail: session.email,
    action: "COOPERATIVE_PROFILE_UPDATED",
    resource: "cooperative_profile",
    details: { code: data.code, name: data.name, accountNumber: data.accountNumber },
  });

  revalidatePath("/dashboard/master/profil-koperasi");
  revalidatePath("/dashboard");
  return { success: true, message: "Profil koperasi berhasil disimpan." };
}

// ---------------------------------------------------------------------------
// 2. Unit Bisnis
// ---------------------------------------------------------------------------
export async function upsertBusinessUnitAction(formData: FormData): Promise<MasterActionResult> {
  const session = await requirePermission("master.org.manage");
  const parsed = simpleMasterSchema.safeParse({
    id: formData.get("id")?.toString() || undefined,
    name: formData.get("name")?.toString() ?? "",
    isActive: formData.get("isActive") === "true" || formData.get("isActive") === "on",
  });
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message ?? "Input tidak valid" };
  }

  const now = new Date();
  const { id, name, isActive } = parsed.data;
  try {
    if (id) {
      await db
        .update(businessUnits)
        .set({ name, isActive, updatedAt: now })
        .where(eq(businessUnits.id, id));
      await logAudit({
        actorId: session.userId,
        actorEmail: session.email,
        action: "BUSINESS_UNIT_UPDATED",
        resource: "business_units",
        details: { id, name, isActive },
      });
    } else {
      const newId = `bu-${randomUUID().slice(0, 8)}`;
      await db
        .insert(businessUnits)
        .values({ id: newId, name, isActive, createdAt: now, updatedAt: now });
      await logAudit({
        actorId: session.userId,
        actorEmail: session.email,
        action: "BUSINESS_UNIT_CREATED",
        resource: "business_units",
        details: { id: newId, name },
      });
    }
    revalidatePath("/dashboard/master/unit-bisnis");
    revalidatePath("/dashboard/master/sub-bisnis");
    return { success: true, message: "Data unit bisnis berhasil disimpan." };
  } catch {
    return { success: false, error: "Nama unit bisnis sudah terdaftar atau gagal disimpan." };
  }
}

export async function deleteBusinessUnitAction(id: string): Promise<MasterActionResult> {
  const session = await requirePermission("master.org.manage");
  try {
    await db.delete(businessUnits).where(eq(businessUnits.id, id));
    await logAudit({
      actorId: session.userId,
      actorEmail: session.email,
      action: "BUSINESS_UNIT_DELETED",
      resource: "business_units",
      details: { id },
    });
    revalidatePath("/dashboard/master/unit-bisnis");
    return { success: true, message: "Unit bisnis berhasil dihapus." };
  } catch {
    return { success: false, error: "Gagal menghapus unit bisnis." };
  }
}

// ---------------------------------------------------------------------------
// 3. Sub Unit Bisnis
// ---------------------------------------------------------------------------
export async function upsertSubBusinessUnitAction(formData: FormData): Promise<MasterActionResult> {
  const session = await requirePermission("master.org.manage");
  const parsed = subBusinessUnitSchema.safeParse({
    id: formData.get("id")?.toString() || undefined,
    name: formData.get("name")?.toString() ?? "",
    businessUnitId: formData.get("businessUnitId")?.toString() || null,
    isActive: formData.get("isActive") === "true" || formData.get("isActive") === "on",
  });
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message ?? "Input tidak valid" };
  }

  const now = new Date();
  const { id, name, businessUnitId, isActive } = parsed.data;
  try {
    if (id) {
      await db
        .update(subBusinessUnits)
        .set({ name, businessUnitId: businessUnitId || null, isActive, updatedAt: now })
        .where(eq(subBusinessUnits.id, id));
      await logAudit({
        actorId: session.userId,
        actorEmail: session.email,
        action: "SUB_BUSINESS_UNIT_UPDATED",
        resource: "sub_business_units",
        details: { id, name, isActive },
      });
    } else {
      const newId = `subbu-${randomUUID().slice(0, 8)}`;
      await db.insert(subBusinessUnits).values({
        id: newId,
        name,
        businessUnitId: businessUnitId || null,
        isActive,
        createdAt: now,
        updatedAt: now,
      });
      await logAudit({
        actorId: session.userId,
        actorEmail: session.email,
        action: "SUB_BUSINESS_UNIT_CREATED",
        resource: "sub_business_units",
        details: { id: newId, name },
      });
    }
    revalidatePath("/dashboard/master/sub-bisnis");
    return { success: true, message: "Data sub unit bisnis berhasil disimpan." };
  } catch {
    return { success: false, error: "Gagal menyimpan sub unit bisnis." };
  }
}

export async function deleteSubBusinessUnitAction(id: string): Promise<MasterActionResult> {
  const session = await requirePermission("master.org.manage");
  try {
    await db.delete(subBusinessUnits).where(eq(subBusinessUnits.id, id));
    await logAudit({
      actorId: session.userId,
      actorEmail: session.email,
      action: "SUB_BUSINESS_UNIT_DELETED",
      resource: "sub_business_units",
      details: { id },
    });
    revalidatePath("/dashboard/master/sub-bisnis");
    return { success: true, message: "Sub unit bisnis berhasil dihapus." };
  } catch {
    return { success: false, error: "Gagal menghapus sub unit bisnis." };
  }
}

// ---------------------------------------------------------------------------
// 4. Eselon
// ---------------------------------------------------------------------------
export async function upsertEchelonAction(formData: FormData): Promise<MasterActionResult> {
  const session = await requirePermission("master.org.manage");
  const parsed = echelonSchema.safeParse({
    id: formData.get("id")?.toString() || undefined,
    name: formData.get("name")?.toString() ?? "",
    mandatoryDeduction: formData.get("mandatoryDeduction")?.toString() ?? "0",
    voluntaryDeduction: formData.get("voluntaryDeduction")?.toString() ?? "0",
    isActive: formData.get("isActive") === "true" || formData.get("isActive") === "on",
  });
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message ?? "Input tidak valid" };
  }

  const now = new Date();
  const { id, name, mandatoryDeduction, voluntaryDeduction, isActive } = parsed.data;
  try {
    if (id) {
      await db
        .update(echelons)
        .set({ name, mandatoryDeduction, voluntaryDeduction, isActive, updatedAt: now })
        .where(eq(echelons.id, id));
      await logAudit({
        actorId: session.userId,
        actorEmail: session.email,
        action: "ECHELON_UPDATED",
        resource: "echelons",
        details: { id, name, mandatoryDeduction, voluntaryDeduction, isActive },
      });
    } else {
      const newId = `ech-${randomUUID().slice(0, 8)}`;
      await db.insert(echelons).values({
        id: newId,
        name,
        mandatoryDeduction,
        voluntaryDeduction,
        isActive,
        createdAt: now,
        updatedAt: now,
      });
      await logAudit({
        actorId: session.userId,
        actorEmail: session.email,
        action: "ECHELON_CREATED",
        resource: "echelons",
        details: { id: newId, name, mandatoryDeduction, voluntaryDeduction },
      });
    }
    revalidatePath("/dashboard/master/eselon");
    return { success: true, message: "Data eselon berhasil disimpan." };
  } catch {
    return { success: false, error: "Nama eselon sudah terdaftar atau gagal disimpan." };
  }
}

export async function deleteEchelonAction(id: string): Promise<MasterActionResult> {
  const session = await requirePermission("master.org.manage");
  try {
    await db.delete(echelons).where(eq(echelons.id, id));
    await logAudit({
      actorId: session.userId,
      actorEmail: session.email,
      action: "ECHELON_DELETED",
      resource: "echelons",
      details: { id },
    });
    revalidatePath("/dashboard/master/eselon");
    return { success: true, message: "Eselon berhasil dihapus." };
  } catch {
    return {
      success: false,
      error: "Eselon tidak dapat dihapus karena masih digunakan oleh data anggota.",
    };
  }
}

// ---------------------------------------------------------------------------
// 5. Anggota + Kirim Undangan (Satuan & Massal)
// ---------------------------------------------------------------------------
export async function upsertMemberAction(formData: FormData): Promise<MasterActionResult> {
  const session = await requirePermission("master.members.manage");
  const parsed = memberSchema.safeParse({
    id: formData.get("id")?.toString() || undefined,
    nip: formData.get("nip")?.toString() ?? "",
    nik: formData.get("nik")?.toString() ?? "",
    name: formData.get("name")?.toString() ?? "",
    position: formData.get("position")?.toString() ?? "",
    echelonId: formData.get("echelonId")?.toString() ?? "",
    businessUnitId: formData.get("businessUnitId")?.toString() || null,
    email: formData.get("email")?.toString() ?? "",
    bankName: formData.get("bankName")?.toString() ?? "BCA",
    bankAccountNumber: formData.get("bankAccountNumber")?.toString() ?? "",
    monthlySalary: formData.get("monthlySalary")?.toString() ?? "8000000",
    isRelatedParty:
      formData.get("isRelatedParty") === "true" || formData.get("isRelatedParty") === "on",
    pdpConsent: formData.get("pdpConsent") === "true" || formData.get("pdpConsent") === "on",
    status: (formData.get("status")?.toString() ?? "AKTIF") as
      "AKTIF" | "TIDAK_AKTIF" | "DITANGGUHKAN",
  });

  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message ?? "Input tidak valid" };
  }

  if (!parsed.data.id && !parsed.data.pdpConsent) {
    return {
      success: false,
      error:
        "Sesuai UU No. 27 Tahun 2022 (UU PDP), persetujuan pemrosesan Data Pribadi Spesifik wajib dicentang saat mendaftarkan anggota baru.",
    };
  }

  const now = new Date();
  const data = parsed.data;
  try {
    if (data.id) {
      await db
        .update(members)
        .set({
          nip: data.nip,
          nik: data.nik,
          name: data.name,
          position: data.position,
          echelonId: data.echelonId,
          businessUnitId: data.businessUnitId || null,
          email: data.email,
          bankName: data.bankName,
          bankAccountNumber: data.bankAccountNumber,
          bankAccountHolder: data.name,
          monthlySalary: data.monthlySalary,
          isRelatedParty: data.isRelatedParty,
          ...(data.pdpConsent ? { pdpConsentAt: now } : {}),
          status: data.status,
          updatedAt: now,
        })
        .where(eq(members.id, data.id));
      await logAudit({
        actorId: session.userId,
        actorEmail: session.email,
        action: "MEMBER_UPDATED",
        resource: "members",
        details: {
          id: data.id,
          nip: data.nip,
          name: data.name,
          isRelatedParty: data.isRelatedParty,
        },
      });
    } else {
      const newId = `mem-${randomUUID().slice(0, 8)}`;
      await db.insert(members).values({
        id: newId,
        nip: data.nip,
        nik: data.nik,
        name: data.name,
        position: data.position,
        echelonId: data.echelonId,
        businessUnitId: data.businessUnitId || null,
        email: data.email,
        bankName: data.bankName,
        bankAccountNumber: data.bankAccountNumber,
        bankAccountHolder: data.name,
        monthlySalary: data.monthlySalary,
        isRelatedParty: data.isRelatedParty,
        pdpConsentAt: now,
        invitationStatus: "BELUM_DIKIRIM",
        status: data.status,
        joinedAt: now.toISOString().slice(0, 10),
        createdAt: now,
        updatedAt: now,
      });
      await logAudit({
        actorId: session.userId,
        actorEmail: session.email,
        action: "MEMBER_CREATED",
        resource: "members",
        details: { id: newId, nip: data.nip, name: data.name },
      });
    }
    revalidatePath("/dashboard/master/anggota");
    return { success: true, message: "Data anggota berhasil disimpan." };
  } catch {
    return { success: false, error: "NIP atau email anggota sudah terdaftar." };
  }
}

export async function sendMemberInvitationAction(memberId: string): Promise<MasterActionResult> {
  const session = await requirePermission("master.members.manage");
  const [target] = await db.select().from(members).where(eq(members.id, memberId)).limit(1);
  if (!target) {
    return { success: false, error: "Anggota tidak ditemukan." };
  }

  await db
    .update(members)
    .set({ invitationStatus: "TERKIRIM", updatedAt: new Date() })
    .where(eq(members.id, memberId));

  await logAudit({
    actorId: session.userId,
    actorEmail: session.email,
    action: "MEMBER_INVITATION_SENT",
    resource: "members",
    details: { memberId, nip: target.nip, email: target.email },
  });

  revalidatePath("/dashboard/master/anggota");
  return { success: true, message: `Undangan berhasil dikirim ke ${target.email}` };
}

export async function sendAllInvitationsAction(): Promise<MasterActionResult> {
  const session = await requirePermission("master.members.manage");
  const pending = await db.select().from(members).where(ne(members.invitationStatus, "TERDAFTAR"));

  if (pending.length === 0) {
    return { success: true, message: "Seluruh anggota sudah terdaftar." };
  }

  await db
    .update(members)
    .set({ invitationStatus: "TERKIRIM", updatedAt: new Date() })
    .where(ne(members.invitationStatus, "TERDAFTAR"));

  await logAudit({
    actorId: session.userId,
    actorEmail: session.email,
    action: "MEMBER_INVITATION_BULK_SENT",
    resource: "members",
    details: { count: pending.length },
  });

  revalidatePath("/dashboard/master/anggota");
  return {
    success: true,
    message: `Undangan berhasil dikirim ke ${pending.length} anggota.`,
  };
}

// ---------------------------------------------------------------------------
// 6. Settlement Anggota Keluar / Resign / Pensiun (DEC-KSP-03)
// ---------------------------------------------------------------------------
export async function settleMemberExitAction(memberId: string): Promise<MasterActionResult> {
  const session = await requirePermission("master.members.manage");
  const [member] = await db.select().from(members).where(eq(members.id, memberId)).limit(1);
  if (!member) {
    return { success: false, error: "Data anggota tidak ditemukan." };
  }
  if (member.status === "TIDAK_AKTIF") {
    return { success: false, error: `Anggota ${member.name} sudah berstatus Tidak Aktif.` };
  }

  // O(1) indexed SQLite aggregations for member savings & active loans
  const [savAggRows, activeLoans, coa] = await Promise.all([
    db
      .select({
        pokok: sql<number>`coalesce(sum(case when ${savingsTransactions.type} = 'POKOK' then (case when ${savingsTransactions.direction} = 'SETORAN' then ${savingsTransactions.amount} else -${savingsTransactions.amount} end) else 0 end), 0)`,
        wajib: sql<number>`coalesce(sum(case when ${savingsTransactions.type} = 'WAJIB' then (case when ${savingsTransactions.direction} = 'SETORAN' then ${savingsTransactions.amount} else -${savingsTransactions.amount} end) else 0 end), 0)`,
        sukarela: sql<number>`coalesce(sum(case when ${savingsTransactions.type} in ('SUKARELA_PAYROLL', 'SUKARELA_TRANSFER') then (case when ${savingsTransactions.direction} = 'SETORAN' then ${savingsTransactions.amount} else -${savingsTransactions.amount} end) else 0 end), 0)`,
      })
      .from(savingsTransactions)
      .where(
        and(
          eq(savingsTransactions.memberId, member.id),
          eq(savingsTransactions.status, "CONFIRMED")
        )
      ),
    db
      .select()
      .from(loans)
      .where(and(eq(loans.memberId, member.id), inArray(loans.status, ["ACTIVE", "DISBURSED"]))),
    resolveKspCoaMap(),
  ]);

  const pokok = Math.max(0, Number(savAggRows[0]?.pokok ?? 0));
  const wajib = Math.max(0, Number(savAggRows[0]?.wajib ?? 0));
  const sukarela = Math.max(0, Number(savAggRows[0]?.sukarela ?? 0));
  const totalSavings = pokok + wajib + sukarela;

  const totalRemainingPrincipal = activeLoans.reduce((s, l) => s + l.remainingPrincipal, 0);
  if (totalRemainingPrincipal > totalSavings) {
    const shortfall = totalRemainingPrincipal - totalSavings;
    return {
      success: false,
      error: `Settlement ditahan: Sisa pokok pinjaman aktif ${member.name} (Rp${totalRemainingPrincipal.toLocaleString("id-ID")}) melebihi total seluruh simpanannya (Rp${totalSavings.toLocaleString("id-ID")}). Lunasi kekurangan Rp${shortfall.toLocaleString("id-ID")} terlebih dahulu via Pelunasan Dipercepat / potong pesangon.`,
    };
  }

  const now = new Date();
  const today = now.toISOString().slice(0, 10);
  const netPayout = totalSavings - totalRemainingPrincipal;
  const exitKey = `EXIT_SETTLEMENT:${member.id}:${today}`;

  await db.transaction(async (tx) => {
    // 1. Mark active loans PAID_OFF via savings net-off compensation
    if (activeLoans.length > 0) {
      const loanIds = activeLoans.map((l) => l.id);
      await tx
        .update(loans)
        .set({
          status: "PAID_OFF",
          remainingPrincipal: 0,
          remainingInterest: 0,
          reviewNote: "Lunas otomatis melalui kompensasi Settlement Anggota Keluar",
          updatedAt: now,
        })
        .where(inArray(loans.id, loanIds));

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
          and(inArray(loanInstallments.loanId, loanIds), ne(loanInstallments.status, "CONFIRMED"))
        );
    }

    // 2. Reclassify Pokok & Wajib into liquid settlement reserve (Sukarela) and offset loan principal
    // so passbook & GL stay strictly synchronized before and after bank transfer proof upload
    const clearRows: Array<typeof savingsTransactions.$inferInsert> = [];
    if (pokok > 0) {
      clearRows.push({
        id: `sav-exit-p-${randomUUID().slice(0, 6)}`,
        memberId: member.id,
        type: "POKOK",
        direction: "PENARIKAN",
        amount: pokok,
        balanceAfter: 0,
        transactionDate: today,
        periodMonth: today.slice(0, 7),
        status: "CONFIRMED",
        confirmedBy: session.name,
        confirmedAt: now,
        notes: `Penutupan Simpanan Pokok Settlement Keluar (${exitKey})`,
        createdAt: now,
        updatedAt: now,
      });
    }
    if (wajib > 0) {
      clearRows.push({
        id: `sav-exit-w-${randomUUID().slice(0, 6)}`,
        memberId: member.id,
        type: "WAJIB",
        direction: "PENARIKAN",
        amount: wajib,
        balanceAfter: 0,
        transactionDate: today,
        periodMonth: today.slice(0, 7),
        status: "CONFIRMED",
        confirmedBy: session.name,
        confirmedAt: now,
        notes: `Penutupan Simpanan Wajib Settlement Keluar (${exitKey})`,
        createdAt: now,
        updatedAt: now,
      });
    }
    const sukarelaDelta = netPayout - sukarela;
    if (sukarelaDelta !== 0) {
      clearRows.push({
        id: `sav-exit-s-${randomUUID().slice(0, 6)}`,
        memberId: member.id,
        type: "SUKARELA_TRANSFER",
        direction: sukarelaDelta > 0 ? "SETORAN" : "PENARIKAN",
        amount: Math.abs(sukarelaDelta),
        balanceAfter: netPayout,
        transactionDate: today,
        periodMonth: today.slice(0, 7),
        status: "CONFIRMED",
        confirmedBy: session.name,
        confirmedAt: now,
        notes: `Reklasifikasi saldo bersih Settlement Keluar (${exitKey})`,
        createdAt: now,
        updatedAt: now,
      });
    }
    if (clearRows.length > 0) {
      await tx.insert(savingsTransactions).values(clearRows);
    }

    // 3. Queue net payout in withdrawal_requests if netPayout > 0
    if (netPayout > 0) {
      await tx.insert(withdrawalRequests).values({
        id: `wd-exit-${randomUUID().slice(0, 6)}`,
        memberId: member.id,
        savingsType: "SUKARELA",
        amount: netPayout,
        bankName: member.bankName,
        bankAccountNumber: member.bankAccountNumber,
        bankAccountHolder: member.bankAccountHolder || member.name,
        transferProofRef: null,
        batchCode: `EXIT${today.replaceAll("-", "")}`,
        requestDate: today,
        status: "APPROVED",
        reviewedBy: session.name,
        reviewedAt: now,
        createdAt: now,
        updatedAt: now,
      });
    }

    // 4. Deactivate member
    await tx
      .update(members)
      .set({ status: "TIDAK_AKTIF", updatedAt: now })
      .where(eq(members.id, member.id));
  });

  // Post balanced compound settlement journal (Equity Pokok/Wajib -> Loan Principal Offset + Liquid Sukarela Payable)
  // Actual Bank credit happens when wd-exit transfer proof is uploaded, preventing double cash deduction.
  const sukarelaDelta = netPayout - sukarela;
  const journalLines = [];
  if (pokok > 0) {
    journalLines.push({
      accountCode: coa.simpananPokok.code,
      accountName: coa.simpananPokok.name,
      debit: pokok,
      credit: 0,
      memo: `Penutupan Simpanan Pokok ${member.name}`,
    });
  }
  if (wajib > 0) {
    journalLines.push({
      accountCode: coa.simpananWajib.code,
      accountName: coa.simpananWajib.name,
      debit: wajib,
      credit: 0,
      memo: `Penutupan Simpanan Wajib ${member.name}`,
    });
  }
  if (sukarelaDelta < 0) {
    journalLines.push({
      accountCode: coa.simpananSukarela.code,
      accountName: coa.simpananSukarela.name,
      debit: Math.abs(sukarelaDelta),
      credit: 0,
      memo: `Kompensasi Simpanan Sukarela untuk pelunasan pinjaman ${member.name}`,
    });
  }
  if (totalRemainingPrincipal > 0) {
    journalLines.push({
      accountCode: coa.piutangPinjaman.code,
      accountName: coa.piutangPinjaman.name,
      debit: 0,
      credit: totalRemainingPrincipal,
      memo: `Kompensasi pelunasan pokok pinjaman ${member.name}`,
    });
  }
  if (sukarelaDelta > 0) {
    journalLines.push({
      accountCode: coa.simpananSukarela.code,
      accountName: coa.simpananSukarela.name,
      debit: 0,
      credit: sukarelaDelta,
      memo: `Cadangan pencairan bersih Settlement Keluar ${member.name}`,
    });
  }
  if (journalLines.length >= 2) {
    await insertBalancedJournalEntry({
      entryDate: today,
      description: `Settlement Penutupan Keanggotaan (Resign/Pensiun) - ${member.name}`,
      sourceType: "AUTO_EXIT_SETTLEMENT",
      sourceKey: exitKey,
      createdBy: session.name,
      lines: journalLines,
    });
  }

  await syncAllKspTransactionsToJournal(session.name);

  await logAudit({
    actorId: session.userId,
    actorEmail: session.email,
    action: "MEMBER_EXIT_SETTLED",
    resource: "members",
    details: {
      memberId: member.id,
      nip: member.nip,
      totalSavings,
      offsetLoanPrincipal: totalRemainingPrincipal,
      netPayout,
    },
  });

  revalidatePath("/dashboard/master/anggota");
  revalidatePath("/dashboard/approval/penarikan");
  revalidatePath("/dashboard/simpanan/buku-tabungan");
  revalidatePath("/dashboard/pinjaman");
  revalidatePath("/dashboard/akuntansi/jurnal");
  revalidatePath("/dashboard/akuntansi/ap-simpanan");
  revalidatePath("/dashboard/akuntansi/ar-pinjaman");
  revalidatePath("/dashboard");

  return {
    success: true,
    message: `Settlement keluar ${member.name} selesai: Total Simpanan Rp${totalSavings.toLocaleString("id-ID")} dikompensasi hutang Rp${totalRemainingPrincipal.toLocaleString("id-ID")}, sisa cair bersih Rp${netPayout.toLocaleString("id-ID")} siap ditransfer.`,
  };
}
