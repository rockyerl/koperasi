import { and, asc, desc, eq, gte, inArray, lte, ne, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  accountingPeriods,
  cashBankAccounts,
  chartOfAccounts,
  interestSettings,
  journalEntries,
  journalLines,
  loanInstallments,
  loans,
  members,
  savingsTransactions,
  shuDistributions,
  withdrawalRequests,
  type AccountingPeriod,
  type CashBankAccount,
  type ChartOfAccount,
} from "@/db/schema";
import { requestCache } from "@/lib/cache";
import {
  calculateCkpnRequirement,
  calculateSavingsTaxPph42,
  computeArAgingBucket,
  computeBalanceSheet,
  computeCashFlowStatement,
  computeEquityChangesStatement,
  computeIncomeStatement,
  computeTrialBalance,
  type ArAgingBucket,
  type BalanceSheetSummary,
  type CashFlowSummary,
  type EquityChangesSummary,
  type IncomeStatementSummary,
  type TrialBalanceSummary,
} from "./calculations";
import { resolveKspCoaMap } from "./auto-journal";

export interface JournalEntryWithLines {
  id: string;
  journalNumber: string;
  entryDate: string;
  periodMonth: string;
  description: string;
  sourceType: string;
  sourceKey: string | null;
  totalDebit: number;
  totalCredit: number;
  createdBy: string;
  lines: Array<{
    id: string;
    accountCode: string;
    accountName: string;
    debit: number;
    credit: number;
    memo: string | null;
  }>;
}

export interface CashBankWithBalance extends CashBankAccount {
  currentBalance: number;
}

export interface GeneralLedgerLine {
  id: string;
  entryDate: string;
  journalNumber: string;
  description: string;
  sourceType: string;
  memo: string | null;
  debit: number;
  credit: number;
  runningBalance: number;
}

export interface ArMemberRow {
  loanId: string;
  transactionCode: string;
  memberId: string;
  nip: string;
  memberName: string;
  approvedAmount: number;
  remainingPrincipal: number;
  remainingInterest: number;
  totalReceivable: number;
  unpaidInstallmentsCount: number;
  overdueAmount: number;
  worstAgingBucket: ArAgingBucket;
  nextDueDate: string | null;
}

export interface ArPinjamanSummary {
  rows: ArMemberRow[];
  totalPrincipalReceivable: number;
  totalInterestReceivable: number;
  totalOverdueAmount: number;
  coaReceivableCode: string;
  coaReceivableBalance: number;
  ckpnCode: string;
  currentCkpnBalance: number;
  recommendedCkpnAmount: number;
  agingTotals: Record<ArAgingBucket, number>;
}

export interface ApMemberRow {
  memberId: string;
  nip: string;
  memberName: string;
  pokokBalance: number;
  wajibBalance: number;
  sukarelaBalance: number;
  totalSavingsLiability: number;
  estimatedMonthlyInterest: number;
  estimatedMonthlyTaxPph42: number;
  pendingWithdrawalAmount: number;
  pendingShuAmount: number;
}

export interface ApSimpananSummary {
  rows: ApMemberRow[];
  totalPokok: number;
  totalWajib: number;
  totalSukarela: number;
  totalEquitySavings: number;
  totalSavingsLiability: number;
  totalPendingWithdrawals: number;
  totalPendingShu: number;
  estimatedMonthlyInterestAccrual: number;
  estimatedMonthlyTaxPph42: number;
  coaEquitySavingsBalance: number;
  coaSavingsLiabilityBalance: number;
}

export const getChartOfAccounts = requestCache(async (): Promise<ChartOfAccount[]> => {
  return db.select().from(chartOfAccounts).orderBy(asc(chartOfAccounts.code));
});

export const getAccountingPeriods = requestCache(async (): Promise<AccountingPeriod[]> => {
  return db.select().from(accountingPeriods).orderBy(desc(accountingPeriods.periodMonth));
});

export async function getJournalEntriesWithLines(): Promise<JournalEntryWithLines[]> {
  const [entries, lines] = await Promise.all([
    db
      .select()
      .from(journalEntries)
      .orderBy(desc(journalEntries.entryDate), desc(journalEntries.createdAt)),
    db.select().from(journalLines),
  ]);

  const linesByJournal = new Map<string, JournalEntryWithLines["lines"]>();
  for (const line of lines) {
    const arr = linesByJournal.get(line.journalId) ?? [];
    arr.push({
      id: line.id,
      accountCode: line.accountCode,
      accountName: line.accountName,
      debit: line.debit,
      credit: line.credit,
      memo: line.memo,
    });
    linesByJournal.set(line.journalId, arr);
  }

  return entries.map((e) => ({
    ...e,
    lines: linesByJournal.get(e.id) ?? [],
  }));
}

async function computeFinancialReportsByRange(
  startDate?: string,
  endDate?: string
): Promise<{
  trialBalance: TrialBalanceSummary;
  incomeStatement: IncomeStatementSummary;
  balanceSheet: BalanceSheetSummary;
  equityChanges: EquityChangesSummary;
  cashFlow: CashFlowSummary;
  periods: AccountingPeriod[];
}> {
  // Push Debit/Credit summation directly into SQLite GROUP BY (returns <= 30 rows instead of N*1000 lines)
  const dateConditions = [];
  if (startDate) dateConditions.push(gte(journalEntries.entryDate, startDate));
  if (endDate) dateConditions.push(lte(journalEntries.entryDate, endDate));

  const aggregatedLinesPromise =
    dateConditions.length > 0
      ? db
          .select({
            accountCode: journalLines.accountCode,
            debit: sql<number>`coalesce(sum(${journalLines.debit}), 0)`,
            credit: sql<number>`coalesce(sum(${journalLines.credit}), 0)`,
          })
          .from(journalLines)
          .innerJoin(journalEntries, eq(journalLines.journalId, journalEntries.id))
          .where(and(...dateConditions))
          .groupBy(journalLines.accountCode)
      : db
          .select({
            accountCode: journalLines.accountCode,
            debit: sql<number>`coalesce(sum(${journalLines.debit}), 0)`,
            credit: sql<number>`coalesce(sum(${journalLines.credit}), 0)`,
          })
          .from(journalLines)
          .groupBy(journalLines.accountCode);

  const cashJournalIdSubquery = db
    .select({ journalId: journalLines.journalId })
    .from(journalLines)
    .where(sql`${journalLines.accountCode} like '1110-%'`);

  const cashCounterConditions = [
    inArray(journalLines.journalId, cashJournalIdSubquery),
    sql`${journalLines.accountCode} not like '1110-%'`,
    ...dateConditions,
  ];

  const cashCounterPromise = db
    .select({
      accountCode: journalLines.accountCode,
      accountName: sql<string>`max(${journalLines.accountName})`,
      debit: sql<number>`coalesce(sum(${journalLines.debit}), 0)`,
      credit: sql<number>`coalesce(sum(${journalLines.credit}), 0)`,
    })
    .from(journalLines)
    .innerJoin(journalEntries, eq(journalLines.journalId, journalEntries.id))
    .where(and(...cashCounterConditions))
    .groupBy(journalLines.accountCode);

  const [coas, groupedMovements, cashCounterRows, periods] = await Promise.all([
    getChartOfAccounts(),
    aggregatedLinesPromise,
    cashCounterPromise,
    getAccountingPeriods(),
  ]);

  const coaTypeMap = new Map(coas.map((c) => [c.code, c]));

  const normalizedMovements = groupedMovements.map((m) => ({
    accountCode: m.accountCode,
    debit: Number(m.debit ?? 0),
    credit: Number(m.credit ?? 0),
  }));

  const trialBalance = computeTrialBalance(coas, normalizedMovements);
  const incomeStatement = computeIncomeStatement(trialBalance.rows);
  const balanceSheet = computeBalanceSheet(trialBalance.rows, incomeStatement.netShu);
  const equityChanges = computeEquityChangesStatement(trialBalance.rows, incomeStatement.netShu);
  const cashFlow = computeCashFlowStatement(
    trialBalance.rows,
    cashCounterRows.map((c) => {
      const ref = coaTypeMap.get(c.accountCode);
      return {
        accountCode: c.accountCode,
        accountName: ref?.name ?? c.accountName ?? c.accountCode,
        accountType: ref?.accountType ?? "OPERASI",
        debit: Number(c.debit ?? 0),
        credit: Number(c.credit ?? 0),
      };
    })
  );

  return {
    trialBalance,
    incomeStatement,
    balanceSheet,
    equityChanges,
    cashFlow,
    periods,
  };
}

const getDefaultFinancialReports = requestCache(() => computeFinancialReportsByRange());

export async function getFinancialReports(params?: {
  startDate?: string;
  endDate?: string;
}): Promise<{
  trialBalance: TrialBalanceSummary;
  incomeStatement: IncomeStatementSummary;
  balanceSheet: BalanceSheetSummary;
  equityChanges: EquityChangesSummary;
  cashFlow: CashFlowSummary;
  periods: AccountingPeriod[];
}> {
  if (!params?.startDate && !params?.endDate) {
    return getDefaultFinancialReports();
  }
  return computeFinancialReportsByRange(params.startDate, params.endDate);
}

export interface KspPrudentialMetrics {
  totalOwnEquity: number;
  liquidCashAndBank: number;
  shortTermSavingsLiability: number;
}

export const getKspPrudentialMetrics = requestCache(async (): Promise<KspPrudentialMetrics> => {
  const reports = await getFinancialReports();
  const totalOwnEquity = Math.max(
    0,
    reports.balanceSheet.totalEquitiesBase + reports.balanceSheet.currentYearShu
  );
  const liquidCashAndBank = reports.trialBalance.rows
    .filter((r) => r.code.startsWith("1110-"))
    .reduce((s, r) => s + (r.endingDebit - r.endingCredit), 0);
  const shortTermSavingsLiability = Math.max(0, reports.balanceSheet.totalLiabilities);

  return {
    totalOwnEquity,
    liquidCashAndBank,
    shortTermSavingsLiability,
  };
});

export async function getCashBankSummary(): Promise<{
  accounts: CashBankWithBalance[];
  coas: ChartOfAccount[];
  recentCashJournals: JournalEntryWithLines[];
  totalCashBankBalance: number;
}> {
  const [banks, reports, recentEntries, coas] = await Promise.all([
    db.select().from(cashBankAccounts).orderBy(asc(cashBankAccounts.coaCode)),
    getFinancialReports(),
    db
      .select()
      .from(journalEntries)
      .where(inArray(journalEntries.sourceType, ["CASH_IN", "CASH_OUT"]))
      .orderBy(desc(journalEntries.entryDate), desc(journalEntries.createdAt))
      .limit(20),
    getChartOfAccounts(),
  ]);

  const recentIds = recentEntries.map((e) => e.id);
  const recentLines =
    recentIds.length > 0
      ? await db.select().from(journalLines).where(inArray(journalLines.journalId, recentIds))
      : [];

  const linesByJournal = new Map<string, JournalEntryWithLines["lines"]>();
  for (const line of recentLines) {
    const arr = linesByJournal.get(line.journalId) ?? [];
    arr.push({
      id: line.id,
      accountCode: line.accountCode,
      accountName: line.accountName,
      debit: line.debit,
      credit: line.credit,
      memo: line.memo,
    });
    linesByJournal.set(line.journalId, arr);
  }

  const recentCashJournals: JournalEntryWithLines[] = recentEntries.map((e) => ({
    ...e,
    lines: linesByJournal.get(e.id) ?? [],
  }));

  const balanceByCode = new Map(reports.trialBalance.rows.map((r) => [r.code, r.netBalance]));

  const accounts: CashBankWithBalance[] = banks.map((b) => ({
    ...b,
    currentBalance: balanceByCode.get(b.coaCode) ?? 0,
  }));

  const totalCashBankBalance = accounts.reduce((s, a) => s + a.currentBalance, 0);

  return {
    accounts,
    coas,
    recentCashJournals,
    totalCashBankBalance,
  };
}

export async function getGeneralLedgerData(): Promise<{
  coas: ChartOfAccount[];
  ledgerByAccount: Record<
    string,
    {
      openingBalance: number;
      normalBalance: string;
      lines: GeneralLedgerLine[];
      endingBalance: number;
    }
  >;
}> {
  // Single indexed SQL JOIN ordered by entry_date + created_at instead of JS sorting
  const [coas, joinedRows] = await Promise.all([
    getChartOfAccounts(),
    db
      .select({
        id: journalLines.id,
        accountCode: journalLines.accountCode,
        debit: journalLines.debit,
        credit: journalLines.credit,
        memo: journalLines.memo,
        entryDate: journalEntries.entryDate,
        journalNumber: journalEntries.journalNumber,
        description: journalEntries.description,
        sourceType: journalEntries.sourceType,
      })
      .from(journalLines)
      .innerJoin(journalEntries, eq(journalLines.journalId, journalEntries.id))
      .orderBy(asc(journalEntries.entryDate), asc(journalEntries.createdAt)),
  ]);

  const ledgerByAccount: Record<
    string,
    {
      openingBalance: number;
      normalBalance: string;
      lines: GeneralLedgerLine[];
      endingBalance: number;
    }
  > = {};

  for (const coa of coas) {
    ledgerByAccount[coa.code] = {
      openingBalance: coa.openingBalance,
      normalBalance: coa.normalBalance,
      lines: [],
      endingBalance: coa.openingBalance,
    };
  }

  for (const row of joinedRows) {
    const bucket = ledgerByAccount[row.accountCode];
    if (!bucket) continue;

    const delta =
      bucket.normalBalance === "DEBIT" ? row.debit - row.credit : row.credit - row.debit;
    bucket.endingBalance += delta;
    bucket.lines.push({
      id: row.id,
      entryDate: row.entryDate,
      journalNumber: row.journalNumber,
      description: row.description,
      sourceType: row.sourceType,
      memo: row.memo,
      debit: row.debit,
      credit: row.credit,
      runningBalance: bucket.endingBalance,
    });
  }

  return { coas, ledgerByAccount };
}

export async function getArPinjamanSummary(): Promise<ArPinjamanSummary> {
  // Predicate pushdown + O(L + I) Map grouping instead of full table scan & O(L * I) nested filter
  const [activeLoans, unpaidInstallments, allMembers, coaMap, reports] = await Promise.all([
    db
      .select()
      .from(loans)
      .where(inArray(loans.status, ["ACTIVE", "DISBURSED"])),
    db
      .select()
      .from(loanInstallments)
      .where(ne(loanInstallments.status, "CONFIRMED"))
      .orderBy(asc(loanInstallments.dueDate)),
    db.select({ id: members.id, nip: members.nip, name: members.name }).from(members),
    resolveKspCoaMap(),
    getFinancialReports(),
  ]);

  const memberMap = new Map(allMembers.map((m) => [m.id, m]));
  const unpaidByLoanId = new Map<string, typeof unpaidInstallments>();
  for (const inst of unpaidInstallments) {
    const list = unpaidByLoanId.get(inst.loanId) ?? [];
    list.push(inst);
    unpaidByLoanId.set(inst.loanId, list);
  }

  const today = new Date().toISOString().slice(0, 10);

  const agingTotals: Record<ArAgingBucket, number> = {
    BELUM_JATUH_TEMPO: 0,
    MENUNGGAK_1_30: 0,
    MENUNGGAK_31_60: 0,
    MENUNGGAK_LEBIH_60: 0,
  };

  const bucketRank: Record<ArAgingBucket, number> = {
    BELUM_JATUH_TEMPO: 0,
    MENUNGGAK_1_30: 1,
    MENUNGGAK_31_60: 2,
    MENUNGGAK_LEBIH_60: 3,
  };

  const rows: ArMemberRow[] = activeLoans.map((loan) => {
    const member = memberMap.get(loan.memberId);
    const unpaid = unpaidByLoanId.get(loan.id) ?? [];

    let overdueAmount = 0;
    let worst: ArAgingBucket = "BELUM_JATUH_TEMPO";

    for (const inst of unpaid) {
      const bucket = computeArAgingBucket(inst.dueDate, today);
      agingTotals[bucket] += inst.totalAmount;
      if (bucket !== "BELUM_JATUH_TEMPO") {
        overdueAmount += inst.totalAmount;
      }
      if (bucketRank[bucket] > bucketRank[worst]) {
        worst = bucket;
      }
    }

    return {
      loanId: loan.id,
      transactionCode: loan.transactionCode,
      memberId: loan.memberId,
      nip: member?.nip ?? "-",
      memberName: member?.name ?? "Anggota",
      approvedAmount: loan.approvedAmount,
      remainingPrincipal: loan.remainingPrincipal,
      remainingInterest: loan.remainingInterest,
      totalReceivable: loan.remainingPrincipal + loan.remainingInterest,
      unpaidInstallmentsCount: unpaid.length,
      overdueAmount,
      worstAgingBucket: worst,
      nextDueDate: unpaid[0]?.dueDate ?? null,
    };
  });

  const coaReceivableCode = coaMap.piutangPinjaman.code;
  const coaRow = reports.trialBalance.rows.find((r) => r.code === coaReceivableCode);
  const ckpnCode = "1130-99";
  const ckpnRow = reports.trialBalance.rows.find((r) => r.code === ckpnCode);
  const currentCkpnBalance = Math.max(
    0,
    (ckpnRow?.endingCredit ?? 0) - (ckpnRow?.endingDebit ?? 0)
  );

  const totalPrincipalReceivable = rows.reduce((s, r) => s + r.remainingPrincipal, 0);
  const totalOverdueAmount = rows.reduce((s, r) => s + r.overdueAmount, 0);
  const performingPrincipal = Math.max(0, totalPrincipalReceivable - totalOverdueAmount);
  const ckpnCalc = calculateCkpnRequirement({ performingPrincipal, agingTotals });

  return {
    rows,
    totalPrincipalReceivable,
    totalInterestReceivable: rows.reduce((s, r) => s + r.remainingInterest, 0),
    totalOverdueAmount,
    coaReceivableCode,
    coaReceivableBalance: coaRow?.netBalance ?? 0,
    ckpnCode,
    currentCkpnBalance,
    recommendedCkpnAmount: ckpnCalc.totalRequiredCkpn,
    agingTotals,
  };
}

export async function getApSimpananSummary(): Promise<ApSimpananSummary> {
  // Push savings, withdrawal, and SHU aggregations into SQLite GROUP BY (O(Members) instead of O(Members * Tx))
  const [allMembers, savingsGrouped, wdGrouped, shuGrouped, interests, coaMap, reports] =
    await Promise.all([
      db
        .select({ id: members.id, nip: members.nip, name: members.name })
        .from(members)
        .orderBy(asc(members.nip)),
      db
        .select({
          memberId: savingsTransactions.memberId,
          pokokNet: sql<number>`coalesce(sum(case when ${savingsTransactions.type} = 'POKOK' then (case when ${savingsTransactions.direction} = 'SETORAN' then ${savingsTransactions.amount} else -${savingsTransactions.amount} end) else 0 end), 0)`,
          wajibNet: sql<number>`coalesce(sum(case when ${savingsTransactions.type} = 'WAJIB' then (case when ${savingsTransactions.direction} = 'SETORAN' then ${savingsTransactions.amount} else -${savingsTransactions.amount} end) else 0 end), 0)`,
          sukarelaNet: sql<number>`coalesce(sum(case when ${savingsTransactions.type} in ('SUKARELA_PAYROLL', 'SUKARELA_TRANSFER') then (case when ${savingsTransactions.direction} = 'SETORAN' then ${savingsTransactions.amount} else -${savingsTransactions.amount} end) else 0 end), 0)`,
        })
        .from(savingsTransactions)
        .where(eq(savingsTransactions.status, "CONFIRMED"))
        .groupBy(savingsTransactions.memberId),
      db
        .select({
          memberId: withdrawalRequests.memberId,
          pendingAmount: sql<number>`coalesce(sum(${withdrawalRequests.amount}), 0)`,
        })
        .from(withdrawalRequests)
        .where(inArray(withdrawalRequests.status, ["PENDING", "APPROVED"]))
        .groupBy(withdrawalRequests.memberId),
      db
        .select({
          memberId: shuDistributions.memberId,
          pendingAmount: sql<number>`coalesce(sum(${shuDistributions.amount}), 0)`,
        })
        .from(shuDistributions)
        .where(eq(shuDistributions.status, "PENDING"))
        .groupBy(shuDistributions.memberId),
      db.select().from(interestSettings).where(eq(interestSettings.scope, "SIMPANAN")),
      resolveKspCoaMap(),
      getFinancialReports(),
    ]);

  const savByMember = new Map(savingsGrouped.map((s) => [s.memberId, s]));
  const wdByMember = new Map(wdGrouped.map((w) => [w.memberId, Number(w.pendingAmount ?? 0)]));
  const shuByMember = new Map(shuGrouped.map((sh) => [sh.memberId, Number(sh.pendingAmount ?? 0)]));

  const rateByCat = new Map(interests.map((i) => [i.category, i.ratePercent]));
  const rPokok = (rateByCat.get("SIMPANAN_POKOK") ?? 2.5) / 100 / 12;
  const rWajib = (rateByCat.get("SIMPANAN_WAJIB") ?? 4.0) / 100 / 12;
  const rSukarela = (rateByCat.get("SIMPANAN_SUKARELA") ?? 5.5) / 100 / 12;

  const rows: ApMemberRow[] = allMembers.map((m) => {
    const sav = savByMember.get(m.id);
    const pokokBalance = Math.max(0, Number(sav?.pokokNet ?? 0));
    const wajibBalance = Math.max(0, Number(sav?.wajibNet ?? 0));
    const sukarelaBalance = Math.max(0, Number(sav?.sukarelaNet ?? 0));
    const pendingWithdrawalAmount = wdByMember.get(m.id) ?? 0;
    const pendingShuAmount = shuByMember.get(m.id) ?? 0;
    const estimatedMonthlyInterest = Math.round(
      pokokBalance * rPokok + wajibBalance * rWajib + sukarelaBalance * rSukarela
    );
    const estimatedMonthlyTaxPph42 = calculateSavingsTaxPph42(estimatedMonthlyInterest);

    return {
      memberId: m.id,
      nip: m.nip,
      memberName: m.name,
      pokokBalance,
      wajibBalance,
      sukarelaBalance,
      totalSavingsLiability: pokokBalance + wajibBalance + sukarelaBalance,
      estimatedMonthlyInterest,
      estimatedMonthlyTaxPph42,
      pendingWithdrawalAmount,
      pendingShuAmount,
    };
  });

  const totalPokok = rows.reduce((s, r) => s + r.pokokBalance, 0);
  const totalWajib = rows.reduce((s, r) => s + r.wajibBalance, 0);
  const totalSukarela = rows.reduce((s, r) => s + r.sukarelaBalance, 0);
  const totalEquitySavings = totalPokok + totalWajib;

  const estimatedMonthlyInterestAccrual = rows.reduce((s, r) => s + r.estimatedMonthlyInterest, 0);
  const estimatedMonthlyTaxPph42 = rows.reduce((s, r) => s + r.estimatedMonthlyTaxPph42, 0);

  const equityCodes = new Set([coaMap.simpananPokok.code, coaMap.simpananWajib.code]);
  const coaEquitySavingsBalance = reports.trialBalance.rows
    .filter((r) => equityCodes.has(r.code))
    .reduce((s, r) => s + r.netBalance, 0);

  const coaLiabilityRow = reports.trialBalance.rows.find(
    (r) => r.code === coaMap.simpananSukarela.code
  );
  const coaSavingsLiabilityBalance = coaLiabilityRow?.netBalance ?? 0;

  return {
    rows,
    totalPokok,
    totalWajib,
    totalSukarela,
    totalEquitySavings,
    totalSavingsLiability: totalPokok + totalWajib + totalSukarela,
    totalPendingWithdrawals: rows.reduce((s, r) => s + r.pendingWithdrawalAmount, 0),
    totalPendingShu: rows.reduce((s, r) => s + r.pendingShuAmount, 0),
    estimatedMonthlyInterestAccrual,
    estimatedMonthlyTaxPph42,
    coaEquitySavingsBalance,
    coaSavingsLiabilityBalance,
  };
}
