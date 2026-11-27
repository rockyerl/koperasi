import { db } from "@/db";
import { loans, loanDocuments, loanInstallments, loanSettlements, members } from "@/db/schema";
import { asc, desc, eq } from "drizzle-orm";

export interface LoanRow {
  id: string;
  transactionCode: string;
  memberId: string;
  nip: string;
  nik: string;
  memberName: string;
  memberPosition: string;
  memberMonthlySalary: number;
  memberIsRelatedParty: boolean;
  requestedAmount: number;
  approvedAmount: number;
  tenorMonths: number;
  interestMethod: string;
  annualInterestRate: number;
  adminFee: number;
  riskSavings: number;
  totalInterest: number;
  totalPayable: number;
  monthlyInstallment: number;
  disbursedAmount: number;
  remainingPrincipal: number;
  remainingInterest: number;
  bankName: string;
  bankAccountNumber: string;
  bankAccountHolder: string;
  sourceAccount: string | null;
  transferProofRef: string | null;
  status: string;
  applicationDate: string;
  disbursedDate: string | null;
  createdBy: string | null;
  reviewNote: string | null;
}

export interface InstallmentRow {
  id: string;
  loanId: string;
  transactionCode: string;
  memberId: string;
  nip: string;
  nik: string;
  memberName: string;
  installmentNumber: number;
  tenorMonths: number;
  paymentMethod: string;
  principalAmount: number;
  interestAmount: number;
  totalAmount: number;
  loanTotalAmount: number;
  dueDate: string;
  paidDate: string | null;
  status: string;
}

export interface SettlementRow {
  id: string;
  loanId: string;
  transactionCode: string;
  memberId: string;
  nip: string;
  memberName: string;
  settlementType: string;
  periodRange: string;
  remainingAmount: number;
  penaltyRate: number;
  penaltyAmount: number;
  totalPayment: number;
  bankName: string;
  bankAccountNumber: string;
  bankAccountHolder: string;
  requestDate: string;
  approvalStatus: string;
  paymentStatus: string;
}

export async function getAllLoans(): Promise<LoanRow[]> {
  const rows = await db
    .select({
      id: loans.id,
      transactionCode: loans.transactionCode,
      memberId: loans.memberId,
      nip: members.nip,
      nik: members.nik,
      memberName: members.name,
      memberPosition: members.position,
      memberMonthlySalary: members.monthlySalary,
      memberIsRelatedParty: members.isRelatedParty,
      requestedAmount: loans.requestedAmount,
      approvedAmount: loans.approvedAmount,
      tenorMonths: loans.tenorMonths,
      interestMethod: loans.interestMethod,
      annualInterestRate: loans.annualInterestRate,
      adminFee: loans.adminFee,
      riskSavings: loans.riskSavings,
      totalInterest: loans.totalInterest,
      totalPayable: loans.totalPayable,
      monthlyInstallment: loans.monthlyInstallment,
      disbursedAmount: loans.disbursedAmount,
      remainingPrincipal: loans.remainingPrincipal,
      remainingInterest: loans.remainingInterest,
      bankName: loans.bankName,
      bankAccountNumber: loans.bankAccountNumber,
      bankAccountHolder: loans.bankAccountHolder,
      sourceAccount: loans.sourceAccount,
      transferProofRef: loans.transferProofRef,
      status: loans.status,
      applicationDate: loans.applicationDate,
      disbursedDate: loans.disbursedDate,
      createdBy: loans.createdBy,
      reviewNote: loans.reviewNote,
    })
    .from(loans)
    .leftJoin(members, eq(loans.memberId, members.id))
    .orderBy(desc(loans.applicationDate));

  return rows.map((r) => ({
    ...r,
    nip: r.nip ?? "-",
    nik: r.nik ?? "-",
    memberName: r.memberName ?? "-",
    memberPosition: r.memberPosition ?? "-",
    memberMonthlySalary: r.memberMonthlySalary ?? 8_000_000,
    memberIsRelatedParty: Boolean(r.memberIsRelatedParty),
  }));
}

export async function getAllLoanDocuments() {
  return db.select().from(loanDocuments);
}

export async function getAllInstallments(): Promise<InstallmentRow[]> {
  const rows = await db
    .select({
      id: loanInstallments.id,
      loanId: loanInstallments.loanId,
      transactionCode: loans.transactionCode,
      memberId: loanInstallments.memberId,
      nip: members.nip,
      nik: members.nik,
      memberName: members.name,
      installmentNumber: loanInstallments.installmentNumber,
      tenorMonths: loans.tenorMonths,
      paymentMethod: loanInstallments.paymentMethod,
      principalAmount: loanInstallments.principalAmount,
      interestAmount: loanInstallments.interestAmount,
      totalAmount: loanInstallments.totalAmount,
      loanTotalAmount: loans.approvedAmount,
      dueDate: loanInstallments.dueDate,
      paidDate: loanInstallments.paidDate,
      status: loanInstallments.status,
    })
    .from(loanInstallments)
    .leftJoin(loans, eq(loanInstallments.loanId, loans.id))
    .leftJoin(members, eq(loanInstallments.memberId, members.id))
    .orderBy(asc(loanInstallments.dueDate), asc(loanInstallments.installmentNumber));

  return rows.map((r) => ({
    ...r,
    transactionCode: r.transactionCode ?? "-",
    nip: r.nip ?? "-",
    nik: r.nik ?? "-",
    memberName: r.memberName ?? "-",
    tenorMonths: r.tenorMonths ?? 12,
    loanTotalAmount: r.loanTotalAmount ?? 0,
  }));
}

export async function getAllSettlements(): Promise<SettlementRow[]> {
  const rows = await db
    .select({
      id: loanSettlements.id,
      loanId: loanSettlements.loanId,
      transactionCode: loans.transactionCode,
      memberId: loanSettlements.memberId,
      nip: members.nip,
      memberName: members.name,
      settlementType: loanSettlements.settlementType,
      periodRange: loanSettlements.periodRange,
      remainingAmount: loanSettlements.remainingAmount,
      penaltyRate: loanSettlements.penaltyRate,
      penaltyAmount: loanSettlements.penaltyAmount,
      totalPayment: loanSettlements.totalPayment,
      bankName: loanSettlements.bankName,
      bankAccountNumber: loanSettlements.bankAccountNumber,
      bankAccountHolder: loanSettlements.bankAccountHolder,
      requestDate: loanSettlements.requestDate,
      approvalStatus: loanSettlements.approvalStatus,
      paymentStatus: loanSettlements.paymentStatus,
    })
    .from(loanSettlements)
    .leftJoin(loans, eq(loanSettlements.loanId, loans.id))
    .leftJoin(members, eq(loanSettlements.memberId, members.id))
    .orderBy(desc(loanSettlements.requestDate));

  return rows.map((r) => ({
    ...r,
    transactionCode: r.transactionCode ?? "-",
    nip: r.nip ?? "-",
    memberName: r.memberName ?? "-",
  }));
}
