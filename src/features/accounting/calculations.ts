export interface CoaAccountInput {
  code: string;
  name: string;
  accountType: string; // ASET | KEWAJIBAN | EKUITAS | PENDAPATAN | BEBAN
  normalBalance: string; // DEBIT | KREDIT
  openingBalance: number;
}

export interface RawJournalLineInput {
  accountCode: string;
  debit: number;
  credit: number;
}

export interface TrialBalanceRow {
  code: string;
  name: string;
  accountType: string;
  normalBalance: string;
  openingDebit: number;
  openingCredit: number;
  periodDebit: number;
  periodCredit: number;
  endingDebit: number;
  endingCredit: number;
  netBalance: number; // Positive in direction of normalBalance
}

export interface TrialBalanceSummary {
  rows: TrialBalanceRow[];
  totalOpeningDebit: number;
  totalOpeningCredit: number;
  totalPeriodDebit: number;
  totalPeriodCredit: number;
  totalEndingDebit: number;
  totalEndingCredit: number;
  isBalanced: boolean;
}

export function computeTrialBalance(
  accounts: CoaAccountInput[],
  lines: RawJournalLineInput[]
): TrialBalanceSummary {
  const movementMap = new Map<string, { debit: number; credit: number }>();
  for (const line of lines) {
    const cur = movementMap.get(line.accountCode) ?? { debit: 0, credit: 0 };
    cur.debit += line.debit;
    cur.credit += line.credit;
    movementMap.set(line.accountCode, cur);
  }

  const rows: TrialBalanceRow[] = accounts.map((acc) => {
    const mov = movementMap.get(acc.code) ?? { debit: 0, credit: 0 };
    const isDebitNormal = acc.normalBalance === "DEBIT";
    const openingDebit = isDebitNormal && acc.openingBalance > 0 ? acc.openingBalance : 0;
    const openingCredit = !isDebitNormal && acc.openingBalance > 0 ? acc.openingBalance : 0;

    // Signed balance where Debit > 0 and Credit < 0
    const signedOpening = openingDebit - openingCredit;
    const signedMovement = mov.debit - mov.credit;
    const signedEnding = signedOpening + signedMovement;

    const endingDebit = signedEnding > 0 ? signedEnding : 0;
    const endingCredit = signedEnding < 0 ? Math.abs(signedEnding) : 0;
    const netBalance = isDebitNormal ? signedEnding : -signedEnding;

    return {
      code: acc.code,
      name: acc.name,
      accountType: acc.accountType,
      normalBalance: acc.normalBalance,
      openingDebit,
      openingCredit,
      periodDebit: mov.debit,
      periodCredit: mov.credit,
      endingDebit,
      endingCredit,
      netBalance,
    };
  });

  const totals = rows.reduce(
    (sum, r) => ({
      totalOpeningDebit: sum.totalOpeningDebit + r.openingDebit,
      totalOpeningCredit: sum.totalOpeningCredit + r.openingCredit,
      totalPeriodDebit: sum.totalPeriodDebit + r.periodDebit,
      totalPeriodCredit: sum.totalPeriodCredit + r.periodCredit,
      totalEndingDebit: sum.totalEndingDebit + r.endingDebit,
      totalEndingCredit: sum.totalEndingCredit + r.endingCredit,
    }),
    {
      totalOpeningDebit: 0,
      totalOpeningCredit: 0,
      totalPeriodDebit: 0,
      totalPeriodCredit: 0,
      totalEndingDebit: 0,
      totalEndingCredit: 0,
    }
  );

  return {
    rows,
    ...totals,
    isBalanced: totals.totalEndingDebit === totals.totalEndingCredit,
  };
}

export interface IncomeStatementSummary {
  revenues: TrialBalanceRow[];
  expenses: TrialBalanceRow[];
  totalRevenue: number;
  totalExpense: number;
  netShu: number;
}

export function computeIncomeStatement(tbRows: TrialBalanceRow[]): IncomeStatementSummary {
  const revenues = tbRows.filter((r) => r.accountType === "PENDAPATAN");
  const expenses = tbRows.filter((r) => r.accountType === "BEBAN");
  const totalRevenue = revenues.reduce((s, r) => s + r.netBalance, 0);
  const totalExpense = expenses.reduce((s, r) => s + r.netBalance, 0);
  return {
    revenues,
    expenses,
    totalRevenue,
    totalExpense,
    netShu: totalRevenue - totalExpense,
  };
}

export interface BalanceSheetSummary {
  assets: TrialBalanceRow[];
  liabilities: TrialBalanceRow[];
  equities: TrialBalanceRow[];
  currentYearShu: number;
  totalAssets: number;
  totalLiabilities: number;
  totalEquitiesBase: number;
  totalLiabilitiesAndEquity: number;
  isBalanced: boolean;
}

export function signedBalanceSheetAmount(row: TrialBalanceRow): number {
  if (row.accountType === "ASET") {
    return row.endingDebit - row.endingCredit;
  }
  return row.endingCredit - row.endingDebit;
}

export function computeBalanceSheet(
  tbRows: TrialBalanceRow[],
  currentYearShu: number
): BalanceSheetSummary {
  const assets = tbRows.filter((r) => r.accountType === "ASET");
  const liabilities = tbRows.filter((r) => r.accountType === "KEWAJIBAN");
  const equities = tbRows.filter((r) => r.accountType === "EKUITAS");

  // Contra-asset safe summation (e.g. 1130-99 CKPN with Credit balance reduces Total Assets)
  const totalAssets = assets.reduce((s, r) => s + signedBalanceSheetAmount(r), 0);
  const totalLiabilities = liabilities.reduce((s, r) => s + signedBalanceSheetAmount(r), 0);
  const totalEquitiesBase = equities.reduce((s, r) => s + signedBalanceSheetAmount(r), 0);
  const totalLiabilitiesAndEquity = totalLiabilities + totalEquitiesBase + currentYearShu;

  return {
    assets,
    liabilities,
    equities,
    currentYearShu,
    totalAssets,
    totalLiabilities,
    totalEquitiesBase,
    totalLiabilitiesAndEquity,
    isBalanced: totalAssets === totalLiabilitiesAndEquity,
  };
}

export interface EquityChangeRow {
  code: string;
  name: string;
  openingBalance: number;
  additions: number;
  deductions: number;
  endingBalance: number;
}

export interface EquityChangesSummary {
  rows: EquityChangeRow[];
  currentYearShu: number;
  totalOpeningEquity: number;
  totalAdditions: number;
  totalDeductions: number;
  totalEndingEquity: number;
}

/**
 * SAK EP 2025 (Permenkop UKM No. 2/2024): Laporan Perubahan Ekuitas Koperasi.
 * Time Complexity: O(A) | Space Complexity: O(A)
 */
export function computeEquityChangesStatement(
  tbRows: TrialBalanceRow[],
  currentYearShu: number
): EquityChangesSummary {
  const equityTb = tbRows.filter((r) => r.accountType === "EKUITAS");
  const rows: EquityChangeRow[] = equityTb.map((r) => {
    const openingBalance = r.openingCredit - r.openingDebit;
    const additions = r.periodCredit;
    const deductions = r.periodDebit;
    const endingBalance = openingBalance + additions - deductions;
    return {
      code: r.code,
      name: r.name,
      openingBalance,
      additions,
      deductions,
      endingBalance,
    };
  });

  const shuAdditions = currentYearShu > 0 ? currentYearShu : 0;
  const shuDeductions = currentYearShu < 0 ? Math.abs(currentYearShu) : 0;

  const totalOpeningEquity = rows.reduce((s, r) => s + r.openingBalance, 0);
  const totalAdditions = rows.reduce((s, r) => s + r.additions, 0) + shuAdditions;
  const totalDeductions = rows.reduce((s, r) => s + r.deductions, 0) + shuDeductions;
  const totalEndingEquity = rows.reduce((s, r) => s + r.endingBalance, 0) + currentYearShu;

  return {
    rows,
    currentYearShu,
    totalOpeningEquity,
    totalAdditions,
    totalDeductions,
    totalEndingEquity,
  };
}

export interface CashCounterMovementInput {
  accountCode: string;
  accountName: string;
  accountType: string;
  debit: number;
  credit: number;
}

export interface CashFlowLineItem {
  accountCode: string;
  label: string;
  inflow: number;
  outflow: number;
  netCashFlow: number;
}

export interface CashFlowSummary {
  operatingItems: CashFlowLineItem[];
  investingItems: CashFlowLineItem[];
  financingItems: CashFlowLineItem[];
  netOperatingCashFlow: number;
  netInvestingCashFlow: number;
  netFinancingCashFlow: number;
  netCashChange: number;
  openingCashBalance: number;
  endingCashBalance: number;
  balanceSheetCashBalance: number;
  isReconciled: boolean;
}

/**
 * SAK EP 2025 (Permenkop UKM No. 2/2024): Laporan Arus Kas Metode Langsung.
 * Derived in O(C) time from SQL-grouped counter-accounts of Cash/Bank (1110-*) journals,
 * guaranteeing openingCashBalance + netCashChange === endingCashBalance.
 */
export function computeCashFlowStatement(
  tbRows: TrialBalanceRow[],
  cashCounterMovements: CashCounterMovementInput[]
): CashFlowSummary {
  const cashRows = tbRows.filter((r) => r.code.startsWith("1110-"));
  const openingCashBalance = cashRows.reduce((s, r) => s + (r.openingDebit - r.openingCredit), 0);
  const balanceSheetCashBalance = cashRows.reduce(
    (s, r) => s + (r.endingDebit - r.endingCredit),
    0
  );

  const operatingItems: CashFlowLineItem[] = [];
  const investingItems: CashFlowLineItem[] = [];
  const financingItems: CashFlowLineItem[] = [];

  for (const m of cashCounterMovements) {
    // In any balanced journal touching Cash/Bank: Delta(Cash) = Credit(Counter) - Debit(Counter)
    const inflow = Math.max(0, m.credit);
    const outflow = Math.max(0, m.debit);
    const netCashFlow = inflow - outflow;
    if (inflow === 0 && outflow === 0) continue;

    const item: CashFlowLineItem = {
      accountCode: m.accountCode,
      label: m.accountName,
      inflow,
      outflow,
      netCashFlow,
    };

    if (
      m.accountType === "EKUITAS" ||
      m.accountCode.startsWith("31") ||
      m.accountCode.startsWith("2140-")
    ) {
      financingItems.push(item);
    } else if (m.accountCode.startsWith("12")) {
      investingItems.push(item);
    } else {
      operatingItems.push(item);
    }
  }

  const netOperatingCashFlow = operatingItems.reduce((s, i) => s + i.netCashFlow, 0);
  const netInvestingCashFlow = investingItems.reduce((s, i) => s + i.netCashFlow, 0);
  const netFinancingCashFlow = financingItems.reduce((s, i) => s + i.netCashFlow, 0);
  const netCashChange = netOperatingCashFlow + netInvestingCashFlow + netFinancingCashFlow;
  const endingCashBalance = openingCashBalance + netCashChange;

  return {
    operatingItems,
    investingItems,
    financingItems,
    netOperatingCashFlow,
    netInvestingCashFlow,
    netFinancingCashFlow,
    netCashChange,
    openingCashBalance,
    endingCashBalance,
    balanceSheetCashBalance,
    isReconciled: endingCashBalance === balanceSheetCashBalance,
  };
}

export type ArAgingBucket =
  "BELUM_JATUH_TEMPO" | "MENUNGGAK_1_30" | "MENUNGGAK_31_60" | "MENUNGGAK_LEBIH_60";

export function computeArAgingBucket(dueDate: string, referenceDate: string): ArAgingBucket {
  const due = new Date(dueDate).getTime();
  const ref = new Date(referenceDate).getTime();
  if (Number.isNaN(due) || Number.isNaN(ref) || ref <= due) {
    return "BELUM_JATUH_TEMPO";
  }
  const diffDays = Math.floor((ref - due) / (1000 * 60 * 60 * 24));
  if (diffDays <= 30) return "MENUNGGAK_1_30";
  if (diffDays <= 60) return "MENUNGGAK_31_60";
  return "MENUNGGAK_LEBIH_60";
}

export interface BuiltJournalLine {
  accountCode: string;
  accountName: string;
  debit: number;
  credit: number;
  memo: string;
}

export type AutoJournalEvent =
  | {
      kind: "SAVINGS_CONFIRMED";
      savingsType: string; // POKOK | WAJIB | SUKARELA_PAYROLL | SUKARELA_TRANSFER
      direction: string; // SETORAN | PENARIKAN
      amount: number;
      memberName: string;
    }
  | {
      kind: "LOAN_DISBURSED";
      approvedAmount: number;
      adminFee: number;
      riskSavings: number;
      disbursedAmount: number;
      memberName: string;
      transactionCode: string;
    }
  | {
      kind: "INSTALLMENT_CONFIRMED";
      principalAmount: number;
      interestAmount: number;
      totalAmount: number;
      installmentNumber: number;
      memberName: string;
    }
  | {
      kind: "SETTLEMENT_CONFIRMED";
      remainingAmount: number;
      penaltyAmount: number;
      totalPayment: number;
      memberName: string;
    }
  | {
      kind: "WITHDRAWAL_DISBURSED";
      savingsType: string;
      amount: number;
      memberName: string;
    }
  | {
      kind: "SHU_CONFIRMED";
      amount: number;
      fiscalYear: number;
      memberName: string;
    };

export interface ResolvedCoaRef {
  code: string;
  name: string;
}

export interface KspCoaMap {
  bankDefault: ResolvedCoaRef;
  simpananPokok: ResolvedCoaRef;
  simpananWajib: ResolvedCoaRef;
  simpananSukarela: ResolvedCoaRef;
  biayaBungaSimpanan: ResolvedCoaRef;
  hutangShu: ResolvedCoaRef;
  piutangPinjaman: ResolvedCoaRef;
  tabunganResiko: ResolvedCoaRef;
  pendapatanAdm: ResolvedCoaRef;
  pendapatanBunga: ResolvedCoaRef;
  pendapatanPenalti: ResolvedCoaRef;
}

export function buildAutoJournalLines(event: AutoJournalEvent, coa: KspCoaMap): BuiltJournalLine[] {
  switch (event.kind) {
    case "SAVINGS_CONFIRMED": {
      const targetSavings =
        event.savingsType === "POKOK"
          ? coa.simpananPokok
          : event.savingsType === "WAJIB"
            ? coa.simpananWajib
            : coa.simpananSukarela;

      if (event.direction === "PENARIKAN") {
        return [
          {
            accountCode: targetSavings.code,
            accountName: targetSavings.name,
            debit: event.amount,
            credit: 0,
            memo: `Penarikan simpanan ${event.memberName}`,
          },
          {
            accountCode: coa.bankDefault.code,
            accountName: coa.bankDefault.name,
            debit: 0,
            credit: event.amount,
            memo: `Kas keluar penarikan ${event.memberName}`,
          },
        ];
      }

      return [
        {
          accountCode: coa.bankDefault.code,
          accountName: coa.bankDefault.name,
          debit: event.amount,
          credit: 0,
          memo: `Setoran simpanan ${event.memberName}`,
        },
        {
          accountCode: targetSavings.code,
          accountName: targetSavings.name,
          debit: 0,
          credit: event.amount,
          memo: `Kewajiban simpanan ${event.memberName}`,
        },
      ];
    }

    case "LOAN_DISBURSED": {
      const lines: BuiltJournalLine[] = [
        {
          accountCode: coa.piutangPinjaman.code,
          accountName: coa.piutangPinjaman.name,
          debit: event.approvedAmount,
          credit: 0,
          memo: `Piutang pinjaman ${event.transactionCode} (${event.memberName})`,
        },
      ];
      // Ensure exact Debit === Credit even if custom fees were edited
      const feesTotal = event.adminFee + event.riskSavings;
      const bankCredit = Math.max(0, event.approvedAmount - feesTotal);

      lines.push({
        accountCode: coa.bankDefault.code,
        accountName: coa.bankDefault.name,
        debit: 0,
        credit: bankCredit,
        memo: `Transfer pencairan pinjaman ${event.memberName}`,
      });
      if (event.adminFee > 0) {
        lines.push({
          accountCode: coa.pendapatanAdm.code,
          accountName: coa.pendapatanAdm.name,
          debit: 0,
          credit: event.adminFee,
          memo: `Potongan biaya admin ${event.transactionCode}`,
        });
      }
      if (event.riskSavings > 0) {
        lines.push({
          accountCode: coa.tabunganResiko.code,
          accountName: coa.tabunganResiko.name,
          debit: 0,
          credit: event.riskSavings,
          memo: `Cadangan tabungan resiko ${event.transactionCode}`,
        });
      }
      return lines;
    }

    case "INSTALLMENT_CONFIRMED": {
      const principal = event.principalAmount;
      const interest = Math.max(0, event.totalAmount - principal);
      const lines: BuiltJournalLine[] = [
        {
          accountCode: coa.bankDefault.code,
          accountName: coa.bankDefault.name,
          debit: event.totalAmount,
          credit: 0,
          memo: `Penerimaan cicilan ke-${event.installmentNumber} ${event.memberName}`,
        },
        {
          accountCode: coa.piutangPinjaman.code,
          accountName: coa.piutangPinjaman.name,
          debit: 0,
          credit: principal,
          memo: `Pelunasan pokok cicilan ke-${event.installmentNumber}`,
        },
      ];
      if (interest > 0) {
        lines.push({
          accountCode: coa.pendapatanBunga.code,
          accountName: coa.pendapatanBunga.name,
          debit: 0,
          credit: interest,
          memo: `Pendapatan bunga cicilan ke-${event.installmentNumber}`,
        });
      }
      return lines;
    }

    case "SETTLEMENT_CONFIRMED": {
      const penalty = Math.max(0, event.totalPayment - event.remainingAmount);
      const principal = event.totalPayment - penalty;
      const lines: BuiltJournalLine[] = [
        {
          accountCode: coa.bankDefault.code,
          accountName: coa.bankDefault.name,
          debit: event.totalPayment,
          credit: 0,
          memo: `Pelunasan dipercepat ${event.memberName}`,
        },
        {
          accountCode: coa.piutangPinjaman.code,
          accountName: coa.piutangPinjaman.name,
          debit: 0,
          credit: principal,
          memo: `Pelunasan sisa pokok ${event.memberName}`,
        },
      ];
      if (penalty > 0) {
        lines.push({
          accountCode: coa.pendapatanPenalti.code,
          accountName: coa.pendapatanPenalti.name,
          debit: 0,
          credit: penalty,
          memo: `Pendapatan penalti pelunasan dipercepat ${event.memberName}`,
        });
      }
      return lines;
    }

    case "WITHDRAWAL_DISBURSED": {
      const targetSavings =
        event.savingsType === "POKOK"
          ? coa.simpananPokok
          : event.savingsType === "WAJIB"
            ? coa.simpananWajib
            : coa.simpananSukarela;
      return [
        {
          accountCode: targetSavings.code,
          accountName: targetSavings.name,
          debit: event.amount,
          credit: 0,
          memo: `Pencairan penarikan simpanan ${event.memberName}`,
        },
        {
          accountCode: coa.bankDefault.code,
          accountName: coa.bankDefault.name,
          debit: 0,
          credit: event.amount,
          memo: `Transfer penarikan simpanan ${event.memberName}`,
        },
      ];
    }

    case "SHU_CONFIRMED": {
      return [
        {
          accountCode: coa.hutangShu.code,
          accountName: coa.hutangShu.name,
          debit: event.amount,
          credit: 0,
          memo: `Pembayaran SHU ${event.fiscalYear} - ${event.memberName}`,
        },
        {
          accountCode: coa.bankDefault.code,
          accountName: coa.bankDefault.name,
          debit: 0,
          credit: event.amount,
          memo: `Transfer SHU ${event.fiscalYear} - ${event.memberName}`,
        },
      ];
    }
  }
}

/**
 * PP No. 15 Tahun 2009: Bunga simpanan koperasi s/d Rp240.000/bulan per anggota dikenai tarif 0%,
 * sedangkan di atas Rp240.000/bulan dikenai PPh Final Pasal 4 ayat (2) sebesar 10%.
 * Time Complexity: O(1) | Space Complexity: O(1)
 */
export function calculateSavingsTaxPph42(monthlyInterestPerMember: number): number {
  if (monthlyInterestPerMember <= 240_000) return 0;
  return Math.round(monthlyInterestPerMember * 0.1);
}

/**
 * SAK EP 2025 & Permenkop UKM No. 2/2024: Evaluates required Cadangan Kerugian Penurunan Nilai (CKPN)
 * from performing loan principal (0.5% general reserve) + overdue AR aging buckets (5%, 25%, 50%).
 * Time Complexity: O(1) | Space Complexity: O(1)
 */
export function calculateCkpnRequirement(params: {
  performingPrincipal: number;
  agingTotals: Record<ArAgingBucket, number>;
}): {
  generalReserve: number;
  substandardReserve: number;
  doubtfulReserve: number;
  lossReserve: number;
  totalRequiredCkpn: number;
} {
  const generalReserve = Math.round(Math.max(0, params.performingPrincipal) * 0.005);
  const substandardReserve = Math.round(Math.max(0, params.agingTotals.MENUNGGAK_1_30) * 0.05);
  const doubtfulReserve = Math.round(Math.max(0, params.agingTotals.MENUNGGAK_31_60) * 0.25);
  const lossReserve = Math.round(Math.max(0, params.agingTotals.MENUNGGAK_LEBIH_60) * 0.5);
  return {
    generalReserve,
    substandardReserve,
    doubtfulReserve,
    lossReserve,
    totalRequiredCkpn: generalReserve + substandardReserve + doubtfulReserve + lossReserve,
  };
}

export interface RatShuMemberInput {
  memberId: string;
  nip: string;
  memberName: string;
  echelonId: string | null;
  modalBalance: number; // Simpanan Pokok + Simpanan Wajib
  loanInterestPaid: number; // Total jasa/bunga pinjaman yang dibayar anggota pada tahun buku
}

export interface RatShuMemberAllocation extends RatShuMemberInput {
  jasaModalAmount: number;
  jasaUsahaAmount: number;
  totalShuAmount: number;
}

export interface RatShuAllocationResult {
  netShu: number;
  jasaModalPool: number;
  jasaUsahaPool: number;
  reserveAndOtherPool: number;
  totalModalBase: number;
  totalLoanInterestBase: number;
  allocations: RatShuMemberAllocation[];
}

/**
 * Automated RAT SHU Calculator (Jasa Modal + Jasa Usaha Anggota).
 * Time Complexity: O(M) single-pass aggregation + O(M) allocation (strictly linear, zero nested loops)
 * Space Complexity: O(M) where M = number of active/eligible members
 */
export function calculateRatShuAllocation(params: {
  netShu: number;
  jasaModalPercent?: number;
  jasaUsahaPercent?: number;
  members: RatShuMemberInput[];
}): RatShuAllocationResult {
  const safeNetShu = Math.max(0, Math.round(params.netShu));
  const jmPct = Math.max(0, Math.min(100, params.jasaModalPercent ?? 25));
  const juPct = Math.max(0, Math.min(100 - jmPct, params.jasaUsahaPercent ?? 30));

  const jasaModalPool = Math.round(safeNetShu * (jmPct / 100));
  const jasaUsahaPool = Math.round(safeNetShu * (juPct / 100));
  const reserveAndOtherPool = Math.max(0, safeNetShu - jasaModalPool - jasaUsahaPool);

  let totalModalBase = 0;
  let totalLoanInterestBase = 0;
  for (const m of params.members) {
    totalModalBase += Math.max(0, m.modalBalance);
    totalLoanInterestBase += Math.max(0, m.loanInterestPaid);
  }

  const allocations: RatShuMemberAllocation[] = [];
  for (const m of params.members) {
    const cleanModal = Math.max(0, m.modalBalance);
    const cleanInterest = Math.max(0, m.loanInterestPaid);
    const jasaModalAmount =
      totalModalBase > 0 ? Math.round((cleanModal / totalModalBase) * jasaModalPool) : 0;
    const jasaUsahaAmount =
      totalLoanInterestBase > 0
        ? Math.round((cleanInterest / totalLoanInterestBase) * jasaUsahaPool)
        : 0;
    const totalShuAmount = jasaModalAmount + jasaUsahaAmount;

    if (totalShuAmount > 0) {
      allocations.push({
        ...m,
        jasaModalAmount,
        jasaUsahaAmount,
        totalShuAmount,
      });
    }
  }

  return {
    netShu: safeNetShu,
    jasaModalPool,
    jasaUsahaPool,
    reserveAndOtherPool,
    totalModalBase,
    totalLoanInterestBase,
    allocations,
  };
}
