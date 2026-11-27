import { db } from "@/db";
import {
  savingsTransactions,
  shuDistributions,
  members,
  echelons,
  loanInstallments,
} from "@/db/schema";
import { and, asc, desc, eq, inArray, lte, ne, gte, sql } from "drizzle-orm";

export interface SavingsTransactionRow {
  id: string;
  memberId: string;
  nip: string;
  memberName: string;
  type: string;
  direction: string;
  amount: number;
  balanceAfter: number;
  transactionDate: string;
  periodMonth: string;
  status: string;
  notes: string | null;
}

export interface ShuRow {
  id: string;
  memberId: string;
  nip: string;
  memberName: string;
  echelonName: string;
  fiscalYear: number;
  amount: number;
  distributionDate: string;
  status: string;
}

export interface PayrollBillingMemberRow {
  memberId: string;
  nip: string;
  memberName: string;
  echelonName: string;
  mandatoryDeduction: number;
  voluntaryDeduction: number;
  installmentDue: number;
  totalPayrollDeduction: number;
}

export async function getSavingsTransactionsByTypes(
  types: string[]
): Promise<SavingsTransactionRow[]> {
  const rows = await db
    .select({
      id: savingsTransactions.id,
      memberId: savingsTransactions.memberId,
      nip: members.nip,
      memberName: members.name,
      type: savingsTransactions.type,
      direction: savingsTransactions.direction,
      amount: savingsTransactions.amount,
      balanceAfter: savingsTransactions.balanceAfter,
      transactionDate: savingsTransactions.transactionDate,
      periodMonth: savingsTransactions.periodMonth,
      status: savingsTransactions.status,
      notes: savingsTransactions.notes,
    })
    .from(savingsTransactions)
    .leftJoin(members, eq(savingsTransactions.memberId, members.id))
    .where(inArray(savingsTransactions.type, types))
    .orderBy(desc(savingsTransactions.transactionDate));

  return rows.map((r) => ({
    ...r,
    nip: r.nip ?? "-",
    memberName: r.memberName ?? "-",
  }));
}

export async function getAllSavingsTransactions(): Promise<SavingsTransactionRow[]> {
  const rows = await db
    .select({
      id: savingsTransactions.id,
      memberId: savingsTransactions.memberId,
      nip: members.nip,
      memberName: members.name,
      type: savingsTransactions.type,
      direction: savingsTransactions.direction,
      amount: savingsTransactions.amount,
      balanceAfter: savingsTransactions.balanceAfter,
      transactionDate: savingsTransactions.transactionDate,
      periodMonth: savingsTransactions.periodMonth,
      status: savingsTransactions.status,
      notes: savingsTransactions.notes,
    })
    .from(savingsTransactions)
    .leftJoin(members, eq(savingsTransactions.memberId, members.id))
    .orderBy(desc(savingsTransactions.transactionDate));

  return rows.map((r) => ({
    ...r,
    nip: r.nip ?? "-",
    memberName: r.memberName ?? "-",
  }));
}

export async function getShuDistributions(): Promise<ShuRow[]> {
  const rows = await db
    .select({
      id: shuDistributions.id,
      memberId: shuDistributions.memberId,
      nip: members.nip,
      memberName: members.name,
      echelonName: echelons.name,
      fiscalYear: shuDistributions.fiscalYear,
      amount: shuDistributions.amount,
      distributionDate: shuDistributions.distributionDate,
      status: shuDistributions.status,
    })
    .from(shuDistributions)
    .leftJoin(members, eq(shuDistributions.memberId, members.id))
    .leftJoin(echelons, eq(shuDistributions.echelonId, echelons.id))
    .orderBy(desc(shuDistributions.fiscalYear), desc(shuDistributions.distributionDate));

  return rows.map((r) => ({
    ...r,
    nip: r.nip ?? "-",
    memberName: r.memberName ?? "-",
    echelonName: r.echelonName ?? "-",
  }));
}

/**
 * Builds monthly HRD payroll deduction schedule in O(M + I_month) via SQL GROUP BY + Map lookup.
 */
export async function getPayrollBillingSchedule(
  periodMonth: string
): Promise<PayrollBillingMemberRow[]> {
  const monthStart = `${periodMonth}-01`;
  const monthEnd = `${periodMonth}-31`;

  const [activeMembers, dueInstAgg] = await Promise.all([
    db
      .select({
        memberId: members.id,
        nip: members.nip,
        memberName: members.name,
        echelonName: echelons.name,
        mandatoryDeduction: echelons.mandatoryDeduction,
        voluntaryDeduction: echelons.voluntaryDeduction,
      })
      .from(members)
      .leftJoin(echelons, eq(members.echelonId, echelons.id))
      .where(eq(members.status, "AKTIF"))
      .orderBy(asc(members.nip)),
    db
      .select({
        memberId: loanInstallments.memberId,
        dueSum: sql<number>`coalesce(sum(${loanInstallments.totalAmount}), 0)`,
      })
      .from(loanInstallments)
      .where(
        and(
          ne(loanInstallments.status, "CONFIRMED"),
          gte(loanInstallments.dueDate, monthStart),
          lte(loanInstallments.dueDate, monthEnd)
        )
      )
      .groupBy(loanInstallments.memberId),
  ]);

  const instByMember = new Map(dueInstAgg.map((r) => [r.memberId, Number(r.dueSum ?? 0)]));

  return activeMembers.map((m) => {
    const mandatoryDeduction = Number(m.mandatoryDeduction ?? 0);
    const voluntaryDeduction = Number(m.voluntaryDeduction ?? 0);
    const installmentDue = instByMember.get(m.memberId) ?? 0;

    return {
      memberId: m.memberId,
      nip: m.nip,
      memberName: m.memberName,
      echelonName: m.echelonName ?? "-",
      mandatoryDeduction,
      voluntaryDeduction,
      installmentDue,
      totalPayrollDeduction: mandatoryDeduction + voluntaryDeduction + installmentDue,
    };
  });
}
