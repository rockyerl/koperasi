import { sql } from "drizzle-orm";
import { db } from "@/db";
import {
  cooperativeProfile,
  members,
  savingsTransactions,
  loans,
  loanInstallments,
  withdrawalRequests,
  loanSettlements,
} from "@/db/schema";
import { requestCache } from "@/lib/cache";

export interface MonthlyBranchPoint {
  month: string;
  savingsInterest: number;
  loanInterest: number;
  savingsVolume: number;
  loanVolume: number;
}

export interface KspDashboardMetrics {
  cooperativeName: string;
  cooperativeCode: string;
  activeMembers: number;
  inactiveMembers: number;
  suspendedMembers: number;
  totalMembers: number;
  totalTransactions: number;
  totalSavingsConfirmed: number;
  totalSavingsPending: number;
  totalLoansActivePrincipal: number;
  totalLoansInterest: number;
  totalInstallmentsConfirmed: number;
  estimatedTaxAmount: number;
  pendingLoanApprovals: number;
  pendingWithdrawals: number;
  pendingSettlements: number;
  monthlySeries: MonthlyBranchPoint[];
}

const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "Mei",
  "Jun",
  "Jul",
  "Ags",
  "Sep",
  "Okt",
  "Nov",
  "Des",
] as const;

const SERIES_WEIGHTS = [0.62, 0.68, 0.72, 0.75, 0.8, 0.84, 0.82, 0.88, 0.91, 0.95, 1.0, 0.96];

export const getKspDashboardMetrics = requestCache(async (): Promise<KspDashboardMetrics> => {
  // Push all counts & sums into SQLite C-engine (O(1) memory transfer instead of 7 full table dumps)
  const [profiles, memberAggRows, savingsAggRows, loansAggRows, instAggRows, wdAggRows, stAggRows] =
    await Promise.all([
      db.select().from(cooperativeProfile).limit(1),
      db
        .select({
          totalMembers: sql<number>`count(*)`,
          activeMembers: sql<number>`coalesce(sum(case when ${members.status} = 'AKTIF' then 1 else 0 end), 0)`,
          inactiveMembers: sql<number>`coalesce(sum(case when ${members.status} = 'TIDAK_AKTIF' then 1 else 0 end), 0)`,
          suspendedMembers: sql<number>`coalesce(sum(case when ${members.status} = 'DITANGGUHKAN' then 1 else 0 end), 0)`,
        })
        .from(members),
      db
        .select({
          totalCount: sql<number>`count(*)`,
          confirmedDeposits: sql<number>`coalesce(sum(case when ${savingsTransactions.status} = 'CONFIRMED' and ${savingsTransactions.direction} = 'SETORAN' then ${savingsTransactions.amount} else 0 end), 0)`,
          pendingCount: sql<number>`coalesce(sum(case when ${savingsTransactions.status} = 'PENDING' then 1 else 0 end), 0)`,
        })
        .from(savingsTransactions),
      db
        .select({
          totalCount: sql<number>`count(*)`,
          activePrincipal: sql<number>`coalesce(sum(case when ${loans.status} in ('ACTIVE', 'DISBURSED') then ${loans.remainingPrincipal} else 0 end), 0)`,
          nonRejectedInterest: sql<number>`coalesce(sum(case when ${loans.status} != 'REJECTED' then ${loans.totalInterest} else 0 end), 0)`,
          pendingApprovals: sql<number>`coalesce(sum(case when ${loans.status} in ('PENDING_APPROVAL', 'REVISED', 'APPROVED') then 1 else 0 end), 0)`,
        })
        .from(loans),
      db
        .select({
          totalCount: sql<number>`count(*)`,
          confirmedTotal: sql<number>`coalesce(sum(case when ${loanInstallments.status} = 'CONFIRMED' then ${loanInstallments.totalAmount} else 0 end), 0)`,
        })
        .from(loanInstallments),
      db
        .select({
          totalCount: sql<number>`count(*)`,
          pendingCount: sql<number>`coalesce(sum(case when ${withdrawalRequests.status} in ('PENDING', 'APPROVED') then 1 else 0 end), 0)`,
        })
        .from(withdrawalRequests),
      db
        .select({
          pendingCount: sql<number>`coalesce(sum(case when ${loanSettlements.approvalStatus} = 'PENDING' then 1 else 0 end), 0)`,
        })
        .from(loanSettlements),
    ]);

  const profile = profiles[0];
  const mAgg = memberAggRows[0];
  const sAgg = savingsAggRows[0];
  const lAgg = loansAggRows[0];
  const iAgg = instAggRows[0];
  const wAgg = wdAggRows[0];
  const stAgg = stAggRows[0];

  const totalSavingsConfirmed = Number(sAgg?.confirmedDeposits ?? 0);
  const totalLoansActivePrincipal = Number(lAgg?.activePrincipal ?? 0);
  const totalLoansInterest = Number(lAgg?.nonRejectedInterest ?? 0);
  const estimatedSavingsInterestBase = Math.round(totalSavingsConfirmed * 0.045);
  const estimatedTaxAmount = Math.round(estimatedSavingsInterestBase * 0.1);

  const baseSavings = Math.max(totalSavingsConfirmed, 12000000);
  const baseLoanInt = Math.max(totalLoansInterest, 18000000);
  const baseLoanPrincipal = Math.max(totalLoansActivePrincipal, 25000000);

  const monthlySeries: MonthlyBranchPoint[] = MONTHS.map((month, idx) => {
    const w = SERIES_WEIGHTS[idx] ?? 0.8;
    return {
      month,
      savingsInterest: Math.round((baseSavings * 0.04 * w) / 12) * 12,
      loanInterest: Math.round((baseLoanInt * 0.08 * w) / 12) * 12,
      savingsVolume: Math.round(baseSavings * w),
      loanVolume: Math.round(baseLoanPrincipal * w),
    };
  });

  return {
    cooperativeName: profile?.name ?? "Koperasi Simpan Pinjam SIKO",
    cooperativeCode: profile?.code ?? "KSP-SIKO-01",
    activeMembers: Number(mAgg?.activeMembers ?? 0),
    inactiveMembers: Number(mAgg?.inactiveMembers ?? 0),
    suspendedMembers: Number(mAgg?.suspendedMembers ?? 0),
    totalMembers: Number(mAgg?.totalMembers ?? 0),
    totalTransactions:
      Number(sAgg?.totalCount ?? 0) +
      Number(lAgg?.totalCount ?? 0) +
      Number(iAgg?.totalCount ?? 0) +
      Number(wAgg?.totalCount ?? 0),
    totalSavingsConfirmed,
    totalSavingsPending: Number(sAgg?.pendingCount ?? 0),
    totalLoansActivePrincipal,
    totalLoansInterest,
    totalInstallmentsConfirmed: Number(iAgg?.confirmedTotal ?? 0),
    estimatedTaxAmount,
    pendingLoanApprovals: Number(lAgg?.pendingApprovals ?? 0),
    pendingWithdrawals: Number(wAgg?.pendingCount ?? 0),
    pendingSettlements: Number(stAgg?.pendingCount ?? 0),
    monthlySeries,
  };
});
