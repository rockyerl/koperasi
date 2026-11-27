export type LoanInterestMethod = "FLAT" | "EFEKTIF";

export interface LoanScheduleItem {
  period: number;
  dueDate: string;
  principal: number;
  interest: number;
  total: number;
}

export interface LoanSimulationResult {
  principal: number;
  tenorMonths: number;
  interestMethod: LoanInterestMethod;
  annualInterestRate: number;
  monthlyInterestRate: number;
  adminFee: number;
  riskSavings: number;
  totalInterest: number;
  totalPayable: number;
  monthlyPrincipal: number;
  monthlyInterest: number;
  monthlyInstallment: number;
  disbursedAmount: number;
  schedule: LoanScheduleItem[];
}

/**
 * Computes full 1..tenorMonths amortization schedule for FLAT or EFEKTIF (Annuity) loans
 * with exact final-period rupiah rounding so sum(schedule.principal) === principal.
 * Time Complexity: O(T) | Space Complexity: O(T), where T = tenorMonths
 */
export function calculateLoanSimulation(params: {
  principal: number;
  tenorMonths: number;
  annualInterestRate: number;
  interestMethod?: LoanInterestMethod;
  adminFeeRate?: number;
  riskSavingsRate?: number;
  startDate?: string;
}): LoanSimulationResult {
  const principal = Math.max(0, Math.round(params.principal));
  const tenorMonths = Math.max(1, Math.round(params.tenorMonths));
  const annualInterestRate = Math.max(0, params.annualInterestRate);
  const interestMethod: LoanInterestMethod =
    params.interestMethod === "EFEKTIF" ? "EFEKTIF" : "FLAT";
  const adminFeeRate = params.adminFeeRate ?? 0.01;
  const riskSavingsRate = params.riskSavingsRate ?? 0.005;

  const adminFee = Math.round(principal * adminFeeRate);
  const riskSavings = Math.round(principal * riskSavingsRate);
  const disbursedAmount = Math.max(0, principal - adminFee - riskSavings);
  const monthlyInterestRate = Number((annualInterestRate / 12).toFixed(2));

  const baseDate = params.startDate ? new Date(params.startDate) : new Date();
  const safeBase = Number.isNaN(baseDate.getTime()) ? new Date() : baseDate;

  const formatDueDate = (periodIndex: number): string => {
    const due = new Date(safeBase.getFullYear(), safeBase.getMonth() + periodIndex, 28);
    const yyyy = due.getFullYear();
    const mm = String(due.getMonth() + 1).padStart(2, "0");
    const dd = String(due.getDate()).padStart(2, "0");
    return `${yyyy}-${mm}-${dd}`;
  };

  const schedule: LoanScheduleItem[] = [];

  if (interestMethod === "EFEKTIF" && principal > 0 && annualInterestRate > 0) {
    const monthlyRateDecimal = annualInterestRate / 100 / 12;
    const factor = Math.pow(1 + monthlyRateDecimal, tenorMonths);
    const annuityPayment = Math.round((principal * (monthlyRateDecimal * factor)) / (factor - 1));

    let remainingBalance = principal;
    let totalInterestAcc = 0;

    for (let i = 1; i <= tenorMonths; i++) {
      const periodInterest = Math.round(remainingBalance * monthlyRateDecimal);
      const periodPrincipal =
        i === tenorMonths
          ? remainingBalance
          : Math.min(remainingBalance, Math.max(0, annuityPayment - periodInterest));
      const periodTotal = periodPrincipal + periodInterest;

      remainingBalance = Math.max(0, remainingBalance - periodPrincipal);
      totalInterestAcc += periodInterest;

      schedule.push({
        period: i,
        dueDate: formatDueDate(i),
        principal: periodPrincipal,
        interest: periodInterest,
        total: periodTotal,
      });
    }

    const totalPayable = principal + totalInterestAcc;
    return {
      principal,
      tenorMonths,
      interestMethod,
      annualInterestRate,
      monthlyInterestRate,
      adminFee,
      riskSavings,
      totalInterest: totalInterestAcc,
      totalPayable,
      monthlyPrincipal: schedule[0]?.principal ?? 0,
      monthlyInterest: schedule[0]?.interest ?? 0,
      monthlyInstallment: annuityPayment,
      disbursedAmount,
      schedule,
    };
  }

  // FLAT method with exact final-installment rounding adjustment
  const years = tenorMonths / 12;
  const totalInterest = Math.round(principal * (annualInterestRate / 100) * years);
  const totalPayable = principal + totalInterest;
  const baseMonthlyPrincipal = Math.round(principal / tenorMonths);
  const baseMonthlyInterest = Math.round(totalInterest / tenorMonths);
  const monthlyInstallment = baseMonthlyPrincipal + baseMonthlyInterest;

  let allocatedPrincipal = 0;
  let allocatedInterest = 0;

  for (let i = 1; i <= tenorMonths; i++) {
    const isLast = i === tenorMonths;
    const periodPrincipal = isLast
      ? Math.max(0, principal - allocatedPrincipal)
      : Math.min(Math.max(0, principal - allocatedPrincipal), baseMonthlyPrincipal);
    const periodInterest = isLast
      ? Math.max(0, totalInterest - allocatedInterest)
      : Math.min(Math.max(0, totalInterest - allocatedInterest), baseMonthlyInterest);

    allocatedPrincipal += periodPrincipal;
    allocatedInterest += periodInterest;

    schedule.push({
      period: i,
      dueDate: formatDueDate(i),
      principal: periodPrincipal,
      interest: periodInterest,
      total: periodPrincipal + periodInterest,
    });
  }

  return {
    principal,
    tenorMonths,
    interestMethod,
    annualInterestRate,
    monthlyInterestRate,
    adminFee,
    riskSavings,
    totalInterest,
    totalPayable,
    monthlyPrincipal: baseMonthlyPrincipal,
    monthlyInterest: baseMonthlyInterest,
    monthlyInstallment,
    disbursedAmount,
    schedule,
  };
}

export interface EarlySettlementCalculation {
  remainingAmount: number;
  penaltyRate: number;
  penaltyAmount: number;
  totalPayment: number;
}

/**
 * Early settlement calculation with configurable penalty percentage.
 * Time Complexity: O(1) | Space Complexity: O(1)
 */
export function calculateEarlySettlement(params: {
  remainingAmount: number;
  penaltyRate?: number;
}): EarlySettlementCalculation {
  const remainingAmount = Math.max(0, Math.round(params.remainingAmount));
  const penaltyRate = params.penaltyRate ?? 3.0;
  const penaltyAmount = Math.round(remainingAmount * (penaltyRate / 100));
  return {
    remainingAmount,
    penaltyRate,
    penaltyAmount,
    totalPayment: remainingAmount + penaltyAmount,
  };
}

export interface MemberDsrEvaluation {
  monthlySalary: number;
  existingMonthlyInstallment: number;
  newMonthlyInstallment: number;
  totalMonthlyInstallment: number;
  dsrPercent: number;
  maxDsrPercent: number;
  maxAllowedInstallment: number;
  remainingInstallmentCapacity: number;
  isEligible: boolean;
}

/**
 * Evaluates Debt Service Ratio (DSR) eligibility for KSP employee payroll deduction.
 * Time Complexity: O(1) | Space Complexity: O(1)
 */
export function calculateMemberDsr(params: {
  monthlySalary: number;
  existingMonthlyInstallment?: number;
  newMonthlyInstallment: number;
  maxDsrPercent?: number;
}): MemberDsrEvaluation {
  const monthlySalary = Math.max(0, Math.round(params.monthlySalary));
  const existingMonthlyInstallment = Math.max(
    0,
    Math.round(params.existingMonthlyInstallment ?? 0)
  );
  const newMonthlyInstallment = Math.max(0, Math.round(params.newMonthlyInstallment));
  const maxDsrPercent = params.maxDsrPercent ?? 40;

  const totalMonthlyInstallment = existingMonthlyInstallment + newMonthlyInstallment;
  const maxAllowedInstallment = Math.round(monthlySalary * (maxDsrPercent / 100));
  const remainingInstallmentCapacity = Math.max(
    0,
    maxAllowedInstallment - existingMonthlyInstallment
  );
  const dsrPercent =
    monthlySalary > 0 ? Number(((totalMonthlyInstallment / monthlySalary) * 100).toFixed(1)) : 100;

  return {
    monthlySalary,
    existingMonthlyInstallment,
    newMonthlyInstallment,
    totalMonthlyInstallment,
    dsrPercent,
    maxDsrPercent,
    maxAllowedInstallment,
    remainingInstallmentCapacity,
    isEligible: monthlySalary > 0 && dsrPercent <= maxDsrPercent,
  };
}

export interface BmppAndLiquidityEvaluation {
  isRelatedParty: boolean;
  bmppLimitPercent: number;
  totalOwnEquity: number;
  maxAllowedLoanBalance: number;
  existingActivePrincipal: number;
  newLoanPrincipal: number;
  projectedLoanBalance: number;
  bmppUsagePercentOfEquity: number;
  isBmppCompliant: boolean;
  liquidCashAndBank: number;
  cashAfterDisbursement: number;
  hasSufficientCash: boolean;
  shortTermSavingsLiability: number;
  projectedCashRatioPercent: number;
  isHealthyLiquidity: boolean;
}

/**
 * Evaluates Permenkop UKM No. 8 Tahun 2023 Pasal 27 (Liquidity) & Pasal 42/47 (BMPP):
 * - Related Party (Pengurus/Pengawas/Pengelola): max 10% of KSP Own Equity (Modal Sendiri)
 * - Regular Member (Pihak Tidak Terkait): max 15% of KSP Own Equity (Modal Sendiri)
 * Time Complexity: O(1) | Space Complexity: O(1)
 */
export function evaluateBmppAndLiquidity(params: {
  isRelatedParty: boolean;
  existingActivePrincipal: number;
  newLoanPrincipal: number;
  totalOwnEquity: number;
  liquidCashAndBank: number;
  shortTermSavingsLiability: number;
}): BmppAndLiquidityEvaluation {
  const totalOwnEquity = Math.max(0, Math.round(params.totalOwnEquity));
  const existingActivePrincipal = Math.max(0, Math.round(params.existingActivePrincipal));
  const newLoanPrincipal = Math.max(0, Math.round(params.newLoanPrincipal));
  const liquidCashAndBank = Math.round(params.liquidCashAndBank);
  const shortTermSavingsLiability = Math.max(0, Math.round(params.shortTermSavingsLiability));

  const bmppLimitPercent = params.isRelatedParty ? 10 : 15;
  const maxAllowedLoanBalance = Math.round(totalOwnEquity * (bmppLimitPercent / 100));
  const projectedLoanBalance = existingActivePrincipal + newLoanPrincipal;
  const bmppUsagePercentOfEquity =
    totalOwnEquity > 0 ? Number(((projectedLoanBalance / totalOwnEquity) * 100).toFixed(2)) : 0;
  const isBmppCompliant =
    totalOwnEquity <= 0 ? true : projectedLoanBalance <= maxAllowedLoanBalance;

  const cashAfterDisbursement = liquidCashAndBank - newLoanPrincipal;
  const hasSufficientCash = liquidCashAndBank >= newLoanPrincipal;
  const projectedCashRatioPercent =
    shortTermSavingsLiability > 0
      ? Number(((Math.max(0, cashAfterDisbursement) / shortTermSavingsLiability) * 100).toFixed(1))
      : 100;

  return {
    isRelatedParty: params.isRelatedParty,
    bmppLimitPercent,
    totalOwnEquity,
    maxAllowedLoanBalance,
    existingActivePrincipal,
    newLoanPrincipal,
    projectedLoanBalance,
    bmppUsagePercentOfEquity,
    isBmppCompliant,
    liquidCashAndBank,
    cashAfterDisbursement,
    hasSufficientCash,
    shortTermSavingsLiability,
    projectedCashRatioPercent,
    isHealthyLiquidity: hasSufficientCash && projectedCashRatioPercent >= 10,
  };
}

export interface UnpaidInstallmentCandidate {
  id: string;
  nip: string;
  memberName: string;
  totalAmount: number;
  dueDate: string;
}

export interface PayrollCsvReconciliationResult {
  parsedRowCount: number;
  matchedIds: string[];
  matchedTotalAmount: number;
  underpaidAnomalies: Array<{
    nip: string;
    memberName: string;
    expectedAmount: number;
    availableAmount: number;
  }>;
  unmatchedNips: string[];
}

/**
 * Parses HRD payroll realization CSV and reconciles against unpaid installments in linear time.
 * Uses a hash Map<nip, availableAmount> instead of nested array scans.
 * Time Complexity: O(R + U) | Space Complexity: O(R), where R = CSV rows, U = unpaid installments
 */
export function parseAndMatchPayrollCsv(
  csvText: string,
  unpaidInstallments: UnpaidInstallmentCandidate[]
): PayrollCsvReconciliationResult {
  const rawLines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (rawLines.length === 0) {
    return {
      parsedRowCount: 0,
      matchedIds: [],
      matchedTotalAmount: 0,
      underpaidAnomalies: [],
      unmatchedNips: [],
    };
  }

  const splitCsvLine = (line: string): string[] => {
    const sep = line.includes(";") && !line.includes(",") ? ";" : ",";
    return line.split(sep).map((cell) => cell.replace(/^"|"$/g, "").trim());
  };

  const firstCells = splitCsvLine(rawLines[0] ?? "").map((c) => c.toLowerCase());
  const hasHeader = firstCells.some(
    (c) =>
      c.includes("nip") || c.includes("nominal") || c.includes("cicilan") || c.includes("amount")
  );

  let nipIdx = 0;
  let amountIdx = 1;

  if (hasHeader) {
    const foundNip = firstCells.findIndex((c) => c.includes("nip"));
    if (foundNip >= 0) nipIdx = foundNip;

    // Prefer specific cicilan column if exported from SIKO HRD billing CSV, else total/nominal/amount
    const foundCicilan = firstCells.findIndex((c) => c.includes("cicilan"));
    const foundNominal = firstCells.findIndex(
      (c) =>
        c.includes("nominal") || c.includes("amount") || c.includes("potong") || c.includes("total")
    );
    if (foundCicilan >= 0) amountIdx = foundCicilan;
    else if (foundNominal >= 0) amountIdx = foundNominal;
  }

  const paidByNip = new Map<string, number>();
  let parsedRowCount = 0;

  for (let i = hasHeader ? 1 : 0; i < rawLines.length; i++) {
    const cells = splitCsvLine(rawLines[i] ?? "");
    const nip = (cells[nipIdx] ?? "").trim();
    const rawAmount = (cells[amountIdx] ?? "").replace(/[^0-9.-]/g, "");
    const amount = Math.round(Number(rawAmount));
    if (!nip || Number.isNaN(amount) || amount <= 0) continue;

    parsedRowCount += 1;
    paidByNip.set(nip, (paidByNip.get(nip) ?? 0) + amount);
  }

  const knownUnpaidNips = new Set<string>();
  const matchedIds: string[] = [];
  let matchedTotalAmount = 0;
  const underpaidAnomalies: PayrollCsvReconciliationResult["underpaidAnomalies"] = [];

  for (const inst of unpaidInstallments) {
    knownUnpaidNips.add(inst.nip);
    const available = paidByNip.get(inst.nip);
    if (available === undefined) continue;

    if (available >= inst.totalAmount) {
      matchedIds.push(inst.id);
      matchedTotalAmount += inst.totalAmount;
      paidByNip.set(inst.nip, available - inst.totalAmount);
    } else if (available > 0) {
      underpaidAnomalies.push({
        nip: inst.nip,
        memberName: inst.memberName,
        expectedAmount: inst.totalAmount,
        availableAmount: available,
      });
      paidByNip.set(inst.nip, 0);
    }
  }

  const unmatchedNips: string[] = [];
  for (const [nip] of paidByNip) {
    if (!knownUnpaidNips.has(nip)) {
      unmatchedNips.push(nip);
    }
  }

  return {
    parsedRowCount,
    matchedIds,
    matchedTotalAmount,
    underpaidAnomalies,
    unmatchedNips,
  };
}
