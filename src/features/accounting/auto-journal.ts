import { randomUUID } from "crypto";
import { eq, inArray, isNotNull } from "drizzle-orm";
import { db } from "@/db";
import {
  accountMappings,
  cashBankAccounts,
  chartOfAccounts,
  journalEntries,
  journalLines,
  loans,
  loanInstallments,
  loanSettlements,
  members,
  savingsTransactions,
  shuDistributions,
  withdrawalRequests,
} from "@/db/schema";
import { requestCache } from "@/lib/cache";
import {
  buildAutoJournalLines,
  type AutoJournalEvent,
  type BuiltJournalLine,
  type KspCoaMap,
  type ResolvedCoaRef,
} from "./calculations";

export const resolveKspCoaMap = requestCache(async (): Promise<KspCoaMap> => {
  const [mappings, coas, banks] = await Promise.all([
    db.select().from(accountMappings),
    db.select({ code: chartOfAccounts.code, name: chartOfAccounts.name }).from(chartOfAccounts),
    db.select({ coaCode: cashBankAccounts.coaCode }).from(cashBankAccounts).limit(1),
  ]);

  const coaByCode = new Map(coas.map((c) => [c.code, c.name]));
  const mapByKey = new Map(mappings.map((m) => [m.mappingKey, m]));

  const resolveKey = (key: string, fallbackCode: string, fallbackName: string): ResolvedCoaRef => {
    const m = mapByKey.get(key);
    if (m) {
      return {
        code: m.accountCode,
        name: coaByCode.get(m.accountCode) ?? m.accountName,
      };
    }
    return {
      code: fallbackCode,
      name: coaByCode.get(fallbackCode) ?? fallbackName,
    };
  };

  const bankCode = banks[0]?.coaCode ?? "1110-02";
  const bankDefault: ResolvedCoaRef = {
    code: bankCode,
    name: coaByCode.get(bankCode) ?? "Bank BCA Operasional KSP",
  };

  return {
    bankDefault,
    simpananPokok: resolveKey("SIMPANAN_POKOK", "3110-02", "Modal Simpanan Pokok Anggota"),
    simpananWajib: resolveKey("SIMPANAN_WAJIB", "3110-03", "Modal Simpanan Wajib Anggota"),
    simpananSukarela: resolveKey(
      "SIMPANAN_SUKARELA",
      "2110-03",
      "Hutang Simpanan Sukarela Anggota"
    ),
    biayaBungaSimpanan: resolveKey("BIAYA_BUNGA", "5110-01", "Beban Bunga Simpanan Anggota"),
    hutangShu: {
      code: "2140-01",
      name: coaByCode.get("2140-01") ?? "Hutang Pembagian SHU Anggota",
    },
    piutangPinjaman: resolveKey("PIUTANG", "1130-01", "Piutang Pinjaman Anggota"),
    tabunganResiko: resolveKey("TABUNGAN_RESIKO", "2120-01", "Dana Cadangan Tabungan Resiko"),
    pendapatanAdm: resolveKey("PENDAPATAN_ADM", "4110-02", "Pendapatan Administrasi Pinjaman"),
    pendapatanBunga: resolveKey("PENDAPATAN_BUNGA", "4110-01", "Pendapatan Bunga Pinjaman Anggota"),
    pendapatanPenalti: resolveKey("PENALTY", "4120-01", "Pendapatan Penalti Pelunasan Dipercepat"),
  };
});

export async function insertBalancedJournalEntry(params: {
  entryDate: string;
  description: string;
  sourceType: string;
  sourceKey?: string | null;
  createdBy: string;
  lines: BuiltJournalLine[];
}): Promise<{ created: boolean; journalId?: string }> {
  const validLines = params.lines.filter((l) => l.debit > 0 || l.credit > 0);
  if (validLines.length < 2) return { created: false };

  const totalDebit = validLines.reduce((s, l) => s + l.debit, 0);
  const totalCredit = validLines.reduce((s, l) => s + l.credit, 0);
  if (totalDebit <= 0 || totalDebit !== totalCredit) {
    return { created: false };
  }

  // Atomic transaction ensuring journal header + lines commit together or roll back cleanly
  return db.transaction(async (tx) => {
    if (params.sourceKey) {
      const existing = await tx
        .select({ id: journalEntries.id })
        .from(journalEntries)
        .where(eq(journalEntries.sourceKey, params.sourceKey))
        .limit(1);
      if (existing.length > 0) {
        return { created: false, journalId: existing[0]?.id };
      }
    }

    const journalId = `jrn-${randomUUID().slice(0, 8)}`;
    const periodMonth = params.entryDate.slice(0, 7);
    const compactMonth = periodMonth.replace("-", "");
    const suffix = randomUUID().slice(0, 5).toUpperCase();
    const journalNumber = `JRN-${compactMonth}-${suffix}`;

    await tx.insert(journalEntries).values({
      id: journalId,
      journalNumber,
      entryDate: params.entryDate,
      periodMonth,
      description: params.description,
      sourceType: params.sourceType,
      sourceKey: params.sourceKey ?? null,
      totalDebit,
      totalCredit,
      createdBy: params.createdBy,
      createdAt: new Date(),
    });

    await tx.insert(journalLines).values(
      validLines.map((line) => ({
        id: `jline-${randomUUID().slice(0, 8)}`,
        journalId,
        accountCode: line.accountCode,
        accountName: line.accountName,
        debit: line.debit,
        credit: line.credit,
        memo: line.memo,
      }))
    );

    return { created: true, journalId };
  });
}

export async function postKspAutoJournal(params: {
  sourceType: string;
  sourceKey: string;
  entryDate: string;
  description: string;
  createdBy: string;
  event: AutoJournalEvent;
}): Promise<{ created: boolean; journalId?: string }> {
  const coa = await resolveKspCoaMap();
  const lines = buildAutoJournalLines(params.event, coa);
  return insertBalancedJournalEntry({
    entryDate: params.entryDate,
    description: params.description,
    sourceType: params.sourceType,
    sourceKey: params.sourceKey,
    createdBy: params.createdBy,
    lines,
  });
}

/**
 * 1-Click Batched Auto-Sync:
 * - Pre-fetches existing sourceKeys in 1 query (eliminating O(N) per-row existence queries)
 * - Pushes status filters into SQLite
 * - Commits all newly discovered journal entries + lines in a single atomic transaction
 */
export async function syncAllKspTransactionsToJournal(actorName: string): Promise<number> {
  const [
    coa,
    existingKeyRows,
    allMembers,
    confirmedSavings,
    confirmedShu,
    disbursedLoans,
    confirmedInstallments,
    confirmedSettlements,
    disbursedWithdrawals,
  ] = await Promise.all([
    resolveKspCoaMap(),
    db
      .select({ sourceKey: journalEntries.sourceKey })
      .from(journalEntries)
      .where(isNotNull(journalEntries.sourceKey)),
    db.select({ id: members.id, name: members.name }).from(members),
    db.select().from(savingsTransactions).where(eq(savingsTransactions.status, "CONFIRMED")),
    db.select().from(shuDistributions).where(eq(shuDistributions.status, "CONFIRMED")),
    db
      .select()
      .from(loans)
      .where(inArray(loans.status, ["DISBURSED", "ACTIVE", "PAID_OFF"])),
    db.select().from(loanInstallments).where(eq(loanInstallments.status, "CONFIRMED")),
    db.select().from(loanSettlements).where(eq(loanSettlements.paymentStatus, "CONFIRMED")),
    db.select().from(withdrawalRequests).where(eq(withdrawalRequests.status, "DISBURSED")),
  ]);

  const existingKeys = new Set(
    existingKeyRows.map((r) => r.sourceKey).filter((k): k is string => Boolean(k))
  );
  const memberMap = new Map(allMembers.map((m) => [m.id, m.name]));

  const pendingEntries: Array<{
    entry: typeof journalEntries.$inferInsert;
    lines: Array<typeof journalLines.$inferInsert>;
  }> = [];

  const now = new Date();

  const stageEntry = (params: {
    entryDate: string;
    description: string;
    sourceType: string;
    sourceKey: string;
    lines: BuiltJournalLine[];
  }) => {
    if (existingKeys.has(params.sourceKey)) return;
    const validLines = params.lines.filter((l) => l.debit > 0 || l.credit > 0);
    if (validLines.length < 2) return;

    const totalDebit = validLines.reduce((s, l) => s + l.debit, 0);
    const totalCredit = validLines.reduce((s, l) => s + l.credit, 0);
    if (totalDebit <= 0 || totalDebit !== totalCredit) return;

    existingKeys.add(params.sourceKey);
    const journalId = `jrn-${randomUUID().slice(0, 8)}`;
    const periodMonth = params.entryDate.slice(0, 7);
    const journalNumber = `JRN-${periodMonth.replace("-", "")}-${randomUUID().slice(0, 5).toUpperCase()}`;

    pendingEntries.push({
      entry: {
        id: journalId,
        journalNumber,
        entryDate: params.entryDate,
        periodMonth,
        description: params.description,
        sourceType: params.sourceType,
        sourceKey: params.sourceKey,
        totalDebit,
        totalCredit,
        createdBy: actorName,
        createdAt: now,
      },
      lines: validLines.map((line) => ({
        id: `jline-${randomUUID().slice(0, 8)}`,
        journalId,
        accountCode: line.accountCode,
        accountName: line.accountName,
        debit: line.debit,
        credit: line.credit,
        memo: line.memo,
      })),
    });
  };

  for (const sav of confirmedSavings) {
    // Skip passbook mirror rows already journaled by WITHDRAWAL or EXIT_SETTLEMENT events
    if (sav.id.startsWith("sav-wd-") || sav.id.startsWith("sav-exit-")) continue;
    const sourceKey = `SAVINGS:${sav.id}`;
    if (existingKeys.has(sourceKey)) continue;
    const memberName = memberMap.get(sav.memberId) ?? "Anggota";
    stageEntry({
      entryDate: sav.transactionDate,
      description: `${sav.direction === "PENARIKAN" ? "Penarikan" : "Setoran"} Simpanan (${sav.type}) - ${memberName}`,
      sourceType: "AUTO_SAVINGS",
      sourceKey,
      lines: buildAutoJournalLines(
        {
          kind: "SAVINGS_CONFIRMED",
          savingsType: sav.type,
          direction: sav.direction,
          amount: sav.amount,
          memberName,
        },
        coa
      ),
    });
  }

  for (const shu of confirmedShu) {
    const sourceKey = `SHU:${shu.id}`;
    if (existingKeys.has(sourceKey)) continue;
    const memberName = memberMap.get(shu.memberId) ?? "Anggota";
    stageEntry({
      entryDate: shu.distributionDate,
      description: `Pembayaran SHU Tahun ${shu.fiscalYear} - ${memberName}`,
      sourceType: "AUTO_SHU",
      sourceKey,
      lines: buildAutoJournalLines(
        {
          kind: "SHU_CONFIRMED",
          amount: shu.amount,
          fiscalYear: shu.fiscalYear,
          memberName,
        },
        coa
      ),
    });
  }

  for (const loan of disbursedLoans) {
    const sourceKey = `LOAN_DISBURSE:${loan.id}`;
    if (existingKeys.has(sourceKey)) continue;
    const memberName = memberMap.get(loan.memberId) ?? "Anggota";
    stageEntry({
      entryDate: loan.disbursedDate ?? loan.applicationDate,
      description: `Pencairan Pinjaman ${loan.transactionCode} - ${memberName}`,
      sourceType: "AUTO_LOAN_DISBURSE",
      sourceKey,
      lines: buildAutoJournalLines(
        {
          kind: "LOAN_DISBURSED",
          approvedAmount: loan.approvedAmount,
          adminFee: loan.adminFee,
          riskSavings: loan.riskSavings,
          disbursedAmount: loan.disbursedAmount,
          memberName,
          transactionCode: loan.transactionCode,
        },
        coa
      ),
    });
  }

  for (const inst of confirmedInstallments) {
    const sourceKey = `INSTALLMENT:${inst.id}`;
    if (existingKeys.has(sourceKey)) continue;
    const memberName = memberMap.get(inst.memberId) ?? "Anggota";
    stageEntry({
      entryDate: inst.paidDate ?? inst.dueDate,
      description: `Setoran Cicilan ke-${inst.installmentNumber} - ${memberName}`,
      sourceType: "AUTO_INSTALLMENT",
      sourceKey,
      lines: buildAutoJournalLines(
        {
          kind: "INSTALLMENT_CONFIRMED",
          principalAmount: inst.principalAmount,
          interestAmount: inst.interestAmount,
          totalAmount: inst.totalAmount,
          installmentNumber: inst.installmentNumber,
          memberName,
        },
        coa
      ),
    });
  }

  for (const st of confirmedSettlements) {
    const sourceKey = `SETTLEMENT:${st.id}`;
    if (existingKeys.has(sourceKey)) continue;
    const memberName = memberMap.get(st.memberId) ?? "Anggota";
    stageEntry({
      entryDate: st.requestDate,
      description: `Pelunasan Dipercepat Pinjaman - ${memberName}`,
      sourceType: "AUTO_SETTLEMENT",
      sourceKey,
      lines: buildAutoJournalLines(
        {
          kind: "SETTLEMENT_CONFIRMED",
          remainingAmount: st.remainingAmount,
          penaltyAmount: st.penaltyAmount,
          totalPayment: st.totalPayment,
          memberName,
        },
        coa
      ),
    });
  }

  for (const wd of disbursedWithdrawals) {
    const sourceKey = `WITHDRAWAL:${wd.id}`;
    if (existingKeys.has(sourceKey)) continue;
    const memberName = memberMap.get(wd.memberId) ?? "Anggota";
    stageEntry({
      entryDate: wd.requestDate,
      description: `Pencairan Penarikan Simpanan (${wd.savingsType}) - ${memberName}`,
      sourceType: "AUTO_WITHDRAWAL",
      sourceKey,
      lines: buildAutoJournalLines(
        {
          kind: "WITHDRAWAL_DISBURSED",
          savingsType: wd.savingsType,
          amount: wd.amount,
          memberName,
        },
        coa
      ),
    });
  }

  if (pendingEntries.length === 0) {
    return 0;
  }

  await db.transaction(async (tx) => {
    await tx.insert(journalEntries).values(pendingEntries.map((p) => p.entry));
    await tx.insert(journalLines).values(pendingEntries.flatMap((p) => p.lines));
  });

  return pendingEntries.length;
}
