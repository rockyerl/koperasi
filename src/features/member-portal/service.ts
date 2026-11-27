import { and, asc, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import {
  businessUnits,
  cooperativeProfile,
  echelons,
  interestSettings,
  loanInstallments,
  loans,
  loanSettlements,
  memberBankAccounts,
  memberDocuments,
  members,
  savingsTransactions,
  shuDistributions,
  withdrawalRequests,
} from "@/db/schema";
import { maskAccountNumber } from "@/lib/utils";

export interface MemberBankItem {
  id: string;
  bankName: string;
  accountNumber: string;
  maskedAccountNumber: string;
  accountHolder: string;
  isPrimary: boolean;
}

export interface MemberDocumentItem {
  id: string;
  docType: string;
  title: string;
  objectKey: string;
  fileName: string;
  status: string;
  uploadedAt: string;
}

export interface MemberHistoryItem {
  id: string;
  category: "SIMPANAN_MASUK" | "PENARIKAN" | "CICILAN" | "PINJAMAN";
  title: string;
  subtitle: string;
  amount: number;
  isOutflow: boolean;
  date: string; // YYYY-MM-DD
  monthGroup: string; // e.g. "November 2026"
  status: string;
  proofKey: string | null;
}

export interface MemberLoanCardData {
  id: string;
  transactionCode: string;
  requestedAmount: number;
  approvedAmount: number;
  tenorMonths: number;
  interestMethod: string;
  annualInterestRate: number;
  monthlyInstallment: number;
  remainingPrincipal: number;
  remainingInterest: number;
  status: string;
  applicationDate: string;
  disbursedDate: string | null;
  paidCount: number;
  nextDueDate: string | null;
  nextDueAmount: number;
  installments: {
    id: string;
    installmentNumber: number;
    principalAmount: number;
    interestAmount: number;
    totalAmount: number;
    dueDate: string;
    paidDate: string | null;
    status: string;
  }[];
}

export interface MemberPortalData {
  profile: {
    id: string;
    nip: string;
    nik: string;
    name: string;
    position: string;
    echelonName: string;
    businessUnitName: string;
    email: string;
    phone: string;
    address: string;
    maritalStatus: string;
    religion: string;
    monthlySalary: number;
    joinedAt: string;
    status: string;
    hasPinConfigured: boolean;
  };
  coopBank: {
    coopName: string;
    bankName: string;
    accountNumber: string;
  };
  savings: {
    pokok: number;
    wajib: number;
    sukarelaConfirmed: number;
    pendingDeposits: number;
    pendingWithdrawals: number;
    availableSukarelaToWithdraw: number;
    totalConfirmedSavings: number;
    sukarelaAnnualRatePercent: number;
    estimatedMonthlyInterest: number;
    totalConfirmedShu: number;
  };
  loanPolicy: {
    annualInterestRate: number;
    interestMethod: "FLAT" | "EFEKTIF";
    maxMonthlyDsrInstallment: number;
    existingMonthlyInstallment: number;
    remainingDsrCapacity: number;
  };
  activeLoan: MemberLoanCardData | null;
  allLoans: MemberLoanCardData[];
  settlements: {
    id: string;
    loanId: string;
    remainingAmount: number;
    penaltyAmount: number;
    totalPayment: number;
    requestDate: string;
    approvalStatus: string;
    paymentStatus: string;
  }[];
  bankAccounts: MemberBankItem[];
  documents: MemberDocumentItem[];
  history: MemberHistoryItem[];
}

const INDONESIAN_MONTHS = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
];

export function formatMonthGroupLabel(isoDate: string): string {
  const [yyyy, mm] = isoDate.split("-");
  const monthIdx = Number(mm) - 1;
  if (!yyyy || Number.isNaN(monthIdx) || monthIdx < 0 || monthIdx > 11) {
    return "Lainnya";
  }
  return `${INDONESIAN_MONTHS[monthIdx]} ${yyyy}`;
}

/**
 * Fetches all scoped financial, profile, bank, document, and timeline data for a single member.
 * Time Complexity: O(S_m + L_m + I_m) where S_m, L_m, I_m are strictly bounded to 1 member's rows.
 */
export async function getMemberPortalData(memberId: string): Promise<MemberPortalData | null> {
  const [
    [memberRow],
    [coopRow],
    savingsRows,
    withdrawalRows,
    shuRows,
    loanRows,
    installmentRows,
    settlementRows,
    bankRows,
    docRows,
    interestRows,
  ] = await Promise.all([
    db
      .select({
        member: members,
        echelonName: echelons.name,
        businessUnitName: businessUnits.name,
      })
      .from(members)
      .leftJoin(echelons, eq(members.echelonId, echelons.id))
      .leftJoin(businessUnits, eq(members.businessUnitId, businessUnits.id))
      .where(eq(members.id, memberId))
      .limit(1),
    db.select().from(cooperativeProfile).limit(1),
    db
      .select()
      .from(savingsTransactions)
      .where(eq(savingsTransactions.memberId, memberId))
      .orderBy(desc(savingsTransactions.transactionDate), desc(savingsTransactions.createdAt)),
    db
      .select()
      .from(withdrawalRequests)
      .where(eq(withdrawalRequests.memberId, memberId))
      .orderBy(desc(withdrawalRequests.requestDate), desc(withdrawalRequests.createdAt)),
    db
      .select()
      .from(shuDistributions)
      .where(
        and(eq(shuDistributions.memberId, memberId), eq(shuDistributions.status, "CONFIRMED"))
      ),
    db
      .select()
      .from(loans)
      .where(eq(loans.memberId, memberId))
      .orderBy(desc(loans.applicationDate), desc(loans.createdAt)),
    db
      .select()
      .from(loanInstallments)
      .where(eq(loanInstallments.memberId, memberId))
      .orderBy(asc(loanInstallments.dueDate), asc(loanInstallments.installmentNumber)),
    db
      .select()
      .from(loanSettlements)
      .where(eq(loanSettlements.memberId, memberId))
      .orderBy(desc(loanSettlements.requestDate)),
    db
      .select()
      .from(memberBankAccounts)
      .where(eq(memberBankAccounts.memberId, memberId))
      .orderBy(desc(memberBankAccounts.isPrimary), asc(memberBankAccounts.createdAt)),
    db
      .select()
      .from(memberDocuments)
      .where(eq(memberDocuments.memberId, memberId))
      .orderBy(desc(memberDocuments.uploadedAt)),
    db.select().from(interestSettings),
  ]);

  if (!memberRow) return null;

  const m = memberRow.member;

  // 1. Aggregate Savings Balances in O(S_m)
  let pokok = 0;
  let wajib = 0;
  let sukarelaConfirmed = 0;
  let pendingDeposits = 0;

  for (const tx of savingsRows) {
    const sign = tx.direction === "PENARIKAN" ? -1 : 1;
    if (tx.status === "CONFIRMED") {
      if (tx.type === "POKOK") pokok += sign * tx.amount;
      else if (tx.type === "WAJIB") wajib += sign * tx.amount;
      else sukarelaConfirmed += sign * tx.amount;
    } else if (tx.status === "PENDING" && tx.direction === "SETORAN") {
      pendingDeposits += tx.amount;
    }
  }

  let pendingWithdrawals = 0;
  for (const wd of withdrawalRows) {
    if (wd.status === "PENDING" || wd.status === "APPROVED") {
      pendingWithdrawals += wd.amount;
    }
  }

  const availableSukarelaToWithdraw = Math.max(0, sukarelaConfirmed - pendingWithdrawals);
  const totalConfirmedSavings =
    Math.max(0, pokok) + Math.max(0, wajib) + Math.max(0, sukarelaConfirmed);

  const sukarelaSetting = interestRows.find((r) => r.category === "SIMPANAN_SUKARELA");
  const loanSetting = interestRows.find((r) => r.category === "PINJAMAN");
  const sukarelaAnnualRatePercent = sukarelaSetting?.ratePercent ?? 5.0;
  const estimatedMonthlyInterest = Math.round(
    (Math.max(0, sukarelaConfirmed) * (sukarelaAnnualRatePercent / 100)) / 12
  );
  const totalConfirmedShu = shuRows.reduce((acc, s) => acc + s.amount, 0);

  // 2. Group installments per loan in O(I_m)
  const instByLoan = new Map<string, typeof installmentRows>();
  for (const inst of installmentRows) {
    const list = instByLoan.get(inst.loanId) ?? [];
    list.push(inst);
    instByLoan.set(inst.loanId, list);
  }

  const mappedLoans: MemberLoanCardData[] = loanRows.map((l) => {
    const insts = instByLoan.get(l.id) ?? [];
    const paidCount = insts.filter((i) => i.status === "CONFIRMED").length;
    const nextUnpaid = insts.find((i) => i.status !== "CONFIRMED");

    return {
      id: l.id,
      transactionCode: l.transactionCode,
      requestedAmount: l.requestedAmount,
      approvedAmount: l.approvedAmount,
      tenorMonths: l.tenorMonths,
      interestMethod: l.interestMethod,
      annualInterestRate: l.annualInterestRate,
      monthlyInstallment: l.monthlyInstallment,
      remainingPrincipal: l.remainingPrincipal,
      remainingInterest: l.remainingInterest,
      status: l.status,
      applicationDate: l.applicationDate,
      disbursedDate: l.disbursedDate,
      paidCount,
      nextDueDate: nextUnpaid?.dueDate ?? null,
      nextDueAmount: nextUnpaid?.totalAmount ?? l.monthlyInstallment,
      installments: insts.map((i) => ({
        id: i.id,
        installmentNumber: i.installmentNumber,
        principalAmount: i.principalAmount,
        interestAmount: i.interestAmount,
        totalAmount: i.totalAmount,
        dueDate: i.dueDate,
        paidDate: i.paidDate,
        status: i.status,
      })),
    };
  });

  const activeLoan =
    mappedLoans.find((l) => l.status === "ACTIVE" || l.status === "DISBURSED") ?? null;

  const existingMonthlyInstallment = mappedLoans
    .filter((l) => l.status === "ACTIVE" || l.status === "DISBURSED")
    .reduce((sum, l) => sum + l.monthlyInstallment, 0);
  const maxMonthlyDsrInstallment = Math.floor(m.monthlySalary * 0.4);
  const remainingDsrCapacity = Math.max(0, maxMonthlyDsrInstallment - existingMonthlyInstallment);

  // 3. Bank accounts (fallback to member's master bank column if table has no entries yet)
  const bankAccounts: MemberBankItem[] =
    bankRows.length > 0
      ? bankRows.map((b) => ({
          id: b.id,
          bankName: b.bankName,
          accountNumber: b.accountNumber,
          maskedAccountNumber: maskAccountNumber(b.accountNumber),
          accountHolder: b.accountHolder,
          isPrimary: b.isPrimary,
        }))
      : m.bankAccountNumber
        ? [
            {
              id: "master-primary",
              bankName: m.bankName,
              accountNumber: m.bankAccountNumber,
              maskedAccountNumber: maskAccountNumber(m.bankAccountNumber),
              accountHolder: m.bankAccountHolder || m.name,
              isPrimary: true,
            },
          ]
        : [];

  // 4. Unified chronological transaction history for Riwayat screen
  const history: MemberHistoryItem[] = [];

  for (const tx of savingsRows) {
    const labelMap: Record<string, string> = {
      POKOK: "Simpanan Pokok",
      WAJIB: "Simpanan Wajib",
      SUKARELA_PAYROLL: "Simpanan Sukarela (Payroll)",
      SUKARELA_TRANSFER: "Simpanan Sukarela",
    };
    const isOut = tx.direction === "PENARIKAN";
    history.push({
      id: `sav-${tx.id}`,
      category: isOut ? "PENARIKAN" : "SIMPANAN_MASUK",
      title: isOut ? "Penarikan Simpanan" : "Tambahan Simpanan",
      subtitle: labelMap[tx.type] ?? tx.type,
      amount: tx.amount,
      isOutflow: isOut,
      date: tx.transactionDate,
      monthGroup: formatMonthGroupLabel(tx.transactionDate),
      status: tx.status,
      proofKey: tx.transferProofRef ?? null,
    });
  }

  for (const wd of withdrawalRows) {
    // DISBURSED withdrawals already generate a PENARIKAN savings_transactions row; include PENDING/APPROVED/REJECTED here
    if (wd.status !== "DISBURSED") {
      history.push({
        id: `wd-${wd.id}`,
        category: "PENARIKAN",
        title: "Pengajuan Penarikan",
        subtitle: `Simpanan Sukarela ke ${wd.bankName}`,
        amount: wd.amount,
        isOutflow: true,
        date: wd.requestDate,
        monthGroup: formatMonthGroupLabel(wd.requestDate),
        status: wd.status,
        proofKey: wd.transferProofRef ?? null,
      });
    }
  }

  for (const inst of installmentRows) {
    if (inst.status === "CONFIRMED" || inst.status === "PENDING_CONFIRMATION") {
      const parentLoan = loanRows.find((l) => l.id === inst.loanId);
      const effectiveDate = inst.paidDate || inst.dueDate;
      history.push({
        id: `inst-${inst.id}`,
        category: "CICILAN",
        title: "Pembayaran Pinjaman",
        subtitle: `Cicilan ke-${inst.installmentNumber} (Tenor: ${parentLoan?.tenorMonths ?? "-"} Bulan)`,
        amount: inst.totalAmount,
        isOutflow: false,
        date: effectiveDate,
        monthGroup: formatMonthGroupLabel(effectiveDate),
        status: inst.status,
        proofKey: null,
      });
    }
  }

  for (const ln of loanRows) {
    const effectiveDate = ln.disbursedDate || ln.applicationDate;
    history.push({
      id: `loan-${ln.id}`,
      category: "PINJAMAN",
      title:
        ln.status === "PENDING_APPROVAL" || ln.status === "REVISED"
          ? "Pengajuan Pinjaman"
          : "Pencairan Pinjaman",
      subtitle: `${ln.transactionCode} (${ln.tenorMonths} Bulan)`,
      amount: ln.approvedAmount,
      isOutflow: false,
      date: effectiveDate,
      monthGroup: formatMonthGroupLabel(effectiveDate),
      status: ln.status,
      proofKey: ln.transferProofRef ?? null,
    });
  }

  history.sort((a, b) => b.date.localeCompare(a.date));

  return {
    profile: {
      id: m.id,
      nip: m.nip,
      nik: m.nik,
      name: m.name,
      position: m.position,
      echelonName: memberRow.echelonName ?? "-",
      businessUnitName: memberRow.businessUnitName ?? "-",
      email: m.email,
      phone: m.phone ?? "-",
      address: m.address ?? "-",
      maritalStatus: m.maritalStatus ?? "Kawin",
      religion: m.religion ?? "Islam",
      monthlySalary: m.monthlySalary,
      joinedAt: m.joinedAt,
      status: m.status,
      hasPinConfigured: Boolean(m.pinHash),
    },
    coopBank: {
      coopName: coopRow?.name ?? "Koperasi Simpan Pinjam SIKO",
      bankName: coopRow?.bankName ?? "BCA",
      accountNumber: coopRow?.accountNumber ?? "101-0023-4401",
    },
    savings: {
      pokok: Math.max(0, pokok),
      wajib: Math.max(0, wajib),
      sukarelaConfirmed: Math.max(0, sukarelaConfirmed),
      pendingDeposits,
      pendingWithdrawals,
      availableSukarelaToWithdraw,
      totalConfirmedSavings,
      sukarelaAnnualRatePercent,
      estimatedMonthlyInterest,
      totalConfirmedShu,
    },
    loanPolicy: {
      annualInterestRate: Math.min(24, loanSetting?.ratePercent ?? 10.0),
      interestMethod: loanSetting?.interestType === "EFEKTIF" ? "EFEKTIF" : "FLAT",
      maxMonthlyDsrInstallment,
      existingMonthlyInstallment,
      remainingDsrCapacity,
    },
    activeLoan,
    allLoans: mappedLoans,
    settlements: settlementRows.map((s) => ({
      id: s.id,
      loanId: s.loanId,
      remainingAmount: s.remainingAmount,
      penaltyAmount: s.penaltyAmount,
      totalPayment: s.totalPayment,
      requestDate: s.requestDate,
      approvalStatus: s.approvalStatus,
      paymentStatus: s.paymentStatus,
    })),
    bankAccounts,
    documents: docRows.map((d) => ({
      id: d.id,
      docType: d.docType,
      title: d.title,
      objectKey: d.objectKey,
      fileName: d.fileName,
      status: d.status,
      uploadedAt: d.uploadedAt,
    })),
    history,
  };
}
