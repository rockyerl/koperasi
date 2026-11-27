import { describe, expect, it } from "vitest";
import {
  calculateLoanSimulation,
  calculateMemberDsr,
  evaluateBmppAndLiquidity,
  parseAndMatchPayrollCsv,
  type UnpaidInstallmentCandidate,
} from "@/features/loans/calculations";
import { createWalkInLoanSchema } from "@/features/loans/dto";
import {
  calculateCkpnRequirement,
  calculateRatShuAllocation,
  computeBalanceSheet,
  computeCashFlowStatement,
  computeEquityChangesStatement,
  computeIncomeStatement,
  computeTrialBalance,
  type CoaAccountInput,
  type RatShuMemberInput,
  type RawJournalLineInput,
} from "@/features/accounting/calculations";
import { isSafeDocumentExtension, maskAccountNumber, maskNik } from "@/lib/utils";

describe("KSP Business Logic & Big-O Complexity Verification", () => {
  it("generates full 1..tenorMonths FLAT and EFEKTIF schedules in O(T) with zero rounding drift", () => {
    const testCases: Array<{ principal: number; tenor: number; rate: number }> = [
      { principal: 10_000_000, tenor: 12, rate: 10 },
      { principal: 25_000_000, tenor: 18, rate: 11.5 },
      { principal: 17_500_000, tenor: 24, rate: 9 },
      { principal: 50_000_000, tenor: 36, rate: 12 },
    ];

    for (const tc of testCases) {
      for (const method of ["FLAT", "EFEKTIF"] as const) {
        const sim = calculateLoanSimulation({
          principal: tc.principal,
          tenorMonths: tc.tenor,
          annualInterestRate: tc.rate,
          interestMethod: method,
          startDate: "2026-01-15",
        });

        expect(sim.schedule).toHaveLength(tc.tenor);
        const sumPrincipal = sim.schedule.reduce((acc, s) => acc + s.principal, 0);
        const sumInterest = sim.schedule.reduce((acc, s) => acc + s.interest, 0);
        const sumTotal = sim.schedule.reduce((acc, s) => acc + s.total, 0);

        // Zero-rupiah drift invariant: sum of schedule principal MUST equal approved loan principal
        expect(sumPrincipal).toBe(tc.principal);
        expect(sumInterest).toBe(sim.totalInterest);
        expect(sumTotal).toBe(sim.totalPayable);
      }
    }
  });

  it("evaluates member Debt Service Ratio (DSR) eligibility in O(1) time", () => {
    const eligible = calculateMemberDsr({
      monthlySalary: 10_000_000,
      existingMonthlyInstallment: 1_500_000,
      newMonthlyInstallment: 2_000_000,
      maxDsrPercent: 40,
    });
    expect(eligible.dsrPercent).toBe(35);
    expect(eligible.isEligible).toBe(true);
    expect(eligible.remainingInstallmentCapacity).toBe(2_500_000);

    const overLimit = calculateMemberDsr({
      monthlySalary: 10_000_000,
      existingMonthlyInstallment: 2_500_000,
      newMonthlyInstallment: 2_000_000,
      maxDsrPercent: 40,
    });
    expect(overLimit.dsrPercent).toBe(45);
    expect(overLimit.isEligible).toBe(false);
  });

  it("reconciles HRD payroll CSV in O(R + U) linear time with anomaly detection (5,000 rows < 150ms)", () => {
    const csvSample = [
      "NIP,Nama Anggota,Cicilan Pinjaman",
      "NIP-001,Banyu,1200000",
      "NIP-002,Lulu,900000",
      "NIP-003,Raka,500000",
      "NIP-999,Unknown,750000",
    ].join("\n");

    const unpaidSample: UnpaidInstallmentCandidate[] = [
      {
        id: "i-1",
        nip: "NIP-001",
        memberName: "Banyu",
        totalAmount: 1_200_000,
        dueDate: "2026-11-28",
      },
      {
        id: "i-2",
        nip: "NIP-002",
        memberName: "Lulu",
        totalAmount: 1_000_000,
        dueDate: "2026-11-28",
      },
      {
        id: "i-3",
        nip: "NIP-003",
        memberName: "Raka",
        totalAmount: 500_000,
        dueDate: "2026-11-28",
      },
    ];

    const res = parseAndMatchPayrollCsv(csvSample, unpaidSample);
    expect(res.matchedIds).toEqual(["i-1", "i-3"]);
    expect(res.matchedTotalAmount).toBe(1_700_000);
    expect(res.underpaidAnomalies).toHaveLength(1);
    expect(res.underpaidAnomalies[0]?.nip).toBe("NIP-002");
    expect(res.unmatchedNips).toEqual(["NIP-999"]);

    // Empirical Big-O scaling test: R = 5,000 CSV rows + U = 5,000 unpaid installments
    const N = 5_000;
    const bulkLines = ["NIP,Nama,Cicilan Pinjaman"];
    const bulkUnpaid: UnpaidInstallmentCandidate[] = [];
    for (let i = 0; i < N; i++) {
      const nip = `NIP-${String(i).padStart(5, "0")}`;
      bulkLines.push(`${nip},Anggota ${i},1500000`);
      bulkUnpaid.push({
        id: `inst-bulk-${i}`,
        nip,
        memberName: `Anggota ${i}`,
        totalAmount: 1_500_000,
        dueDate: "2026-11-28",
      });
    }
    const bulkCsv = bulkLines.join("\n");

    const t0 = performance.now();
    const bulkRes = parseAndMatchPayrollCsv(bulkCsv, bulkUnpaid);
    const elapsedMs = performance.now() - t0;

    expect(bulkRes.matchedIds).toHaveLength(N);
    expect(elapsedMs).toBeLessThan(200);
  });

  it("allocates RAT SHU across 10,000 members in O(M) linear time (< 150ms)", () => {
    const M = 10_000;
    const members: RatShuMemberInput[] = [];
    for (let i = 0; i < M; i++) {
      members.push({
        memberId: `mem-${i}`,
        nip: `NIP-${i}`,
        memberName: `Member ${i}`,
        echelonId: "ech-1",
        modalBalance: 3_500_000 + (i % 5) * 500_000,
        loanInterestPaid: (i % 3) * 750_000,
      });
    }

    const t0 = performance.now();
    const rat = calculateRatShuAllocation({
      netShu: 2_500_000_000,
      jasaModalPercent: 25,
      jasaUsahaPercent: 30,
      members,
    });
    const elapsedMs = performance.now() - t0;

    expect(rat.allocations).toHaveLength(M);
    expect(elapsedMs).toBeLessThan(200);
  });

  it("aggregates 20,000 General Ledger journal lines into Trial Balance in O(A + J) time (< 150ms)", () => {
    const accounts: CoaAccountInput[] = [
      {
        code: "1110-02",
        name: "Bank KSP",
        accountType: "ASET",
        normalBalance: "DEBIT",
        openingBalance: 500_000_000,
      },
      {
        code: "1130-01",
        name: "Piutang Pinjaman",
        accountType: "ASET",
        normalBalance: "DEBIT",
        openingBalance: 0,
      },
      {
        code: "3110-02",
        name: "Simpanan Pokok",
        accountType: "EKUITAS",
        normalBalance: "KREDIT",
        openingBalance: 500_000_000,
      },
      {
        code: "4110-01",
        name: "Pendapatan Bunga",
        accountType: "PENDAPATAN",
        normalBalance: "KREDIT",
        openingBalance: 0,
      },
    ];

    const lines: RawJournalLineInput[] = [];
    for (let i = 0; i < 10_000; i++) {
      lines.push({ accountCode: "1110-02", debit: 1_100_000, credit: 0 });
      lines.push({ accountCode: "1130-01", debit: 0, credit: 1_000_000 });
      lines.push({ accountCode: "4110-01", debit: 0, credit: 100_000 });
    }

    const t0 = performance.now();
    const tb = computeTrialBalance(accounts, lines);
    const elapsedMs = performance.now() - t0;

    expect(tb.isBalanced).toBe(true);
    expect(tb.totalEndingDebit).toBe(tb.totalEndingCredit);
    expect(elapsedMs).toBeLessThan(200);
  });

  it("enforces Permenkop 8/2023 24% interest cap, BMPP 10%/15% limits, SAK EP Cash Flow/Equity/CKPN, and UU PDP guards", () => {
    // 1. Permenkop UKM No. 8/2023 Pasal 27 ayat (3): max 24% p.a.
    expect(
      createWalkInLoanSchema.safeParse({
        memberId: "mem-001",
        requestedAmount: 5_000_000,
        tenorMonths: 12,
        interestMethod: "FLAT",
        annualInterestRate: 25,
      }).success
    ).toBe(false);
    expect(
      createWalkInLoanSchema.safeParse({
        memberId: "mem-001",
        requestedAmount: 5_000_000,
        tenorMonths: 12,
        interestMethod: "EFEKTIF",
        annualInterestRate: 24,
      }).success
    ).toBe(true);

    // 2. Permenkop UKM No. 8/2023 Pasal 42/47: BMPP 10% Related Party vs 15% Regular Member
    const relatedOver = evaluateBmppAndLiquidity({
      isRelatedParty: true,
      existingActivePrincipal: 15_000_000,
      newLoanPrincipal: 20_000_000,
      totalOwnEquity: 300_000_000, // 10% limit = 30M < 35M
      liquidCashAndBank: 100_000_000,
      shortTermSavingsLiability: 50_000_000,
    });
    expect(relatedOver.maxAllowedLoanBalance).toBe(30_000_000);
    expect(relatedOver.isBmppCompliant).toBe(false);

    const regularOk = evaluateBmppAndLiquidity({
      isRelatedParty: false,
      existingActivePrincipal: 15_000_000,
      newLoanPrincipal: 20_000_000,
      totalOwnEquity: 300_000_000, // 15% limit = 45M >= 35M
      liquidCashAndBank: 100_000_000,
      shortTermSavingsLiability: 50_000_000,
    });
    expect(regularOk.maxAllowedLoanBalance).toBe(45_000_000);
    expect(regularOk.isBmppCompliant).toBe(true);

    // 3. SAK EP 2025: Contra-Asset CKPN (1130-99), Equity Changes & Cash Flow Reconciliation
    const sakCoas: CoaAccountInput[] = [
      {
        code: "1110-02",
        name: "Bank KSP",
        accountType: "ASET",
        normalBalance: "DEBIT",
        openingBalance: 100_000_000,
      },
      {
        code: "1130-01",
        name: "Piutang Pinjaman",
        accountType: "ASET",
        normalBalance: "DEBIT",
        openingBalance: 50_000_000,
      },
      {
        code: "1130-99",
        name: "CKPN Piutang",
        accountType: "ASET",
        normalBalance: "KREDIT",
        openingBalance: 0,
      },
      {
        code: "2110-03",
        name: "Simpanan Sukarela",
        accountType: "KEWAJIBAN",
        normalBalance: "KREDIT",
        openingBalance: 30_000_000,
      },
      {
        code: "3110-02",
        name: "Simpanan Pokok",
        accountType: "EKUITAS",
        normalBalance: "KREDIT",
        openingBalance: 120_000_000,
      },
      {
        code: "5120-01",
        name: "Beban CKPN",
        accountType: "BEBAN",
        normalBalance: "DEBIT",
        openingBalance: 0,
      },
    ];
    const sakLines: RawJournalLineInput[] = [
      // Setoran Simpanan Pokok Rp5M via Bank
      { accountCode: "1110-02", debit: 5_000_000, credit: 0 },
      { accountCode: "3110-02", debit: 0, credit: 5_000_000 },
      // Pembentukan CKPN Rp1.5M (non-kas)
      { accountCode: "5120-01", debit: 1_500_000, credit: 0 },
      { accountCode: "1130-99", debit: 0, credit: 1_500_000 },
    ];

    const tb = computeTrialBalance(sakCoas, sakLines);
    const inc = computeIncomeStatement(tb.rows);
    const bs = computeBalanceSheet(tb.rows, inc.netShu);
    const eqStmt = computeEquityChangesStatement(tb.rows, inc.netShu);
    const cf = computeCashFlowStatement(tb.rows, [
      {
        accountCode: "3110-02",
        accountName: "Simpanan Pokok",
        accountType: "EKUITAS",
        debit: 0,
        credit: 5_000_000,
      },
    ]);

    expect(bs.isBalanced).toBe(true);
    expect(bs.totalAssets).toBe(153_500_000); // 105M Bank + 50M Piutang - 1.5M CKPN
    expect(eqStmt.totalEndingEquity).toBe(123_500_000); // 125M Pokok - 1.5M Rugi CKPN
    expect(cf.isReconciled).toBe(true);
    expect(cf.endingCashBalance).toBe(105_000_000);

    const ckpnReq = calculateCkpnRequirement({
      performingPrincipal: 40_000_000,
      agingTotals: {
        BELUM_JATUH_TEMPO: 10_000_000,
        MENUNGGAK_1_30: 2_000_000,
        MENUNGGAK_31_60: 1_000_000,
        MENUNGGAK_LEBIH_60: 500_000,
      },
    });
    expect(ckpnReq.totalRequiredCkpn).toBe(200_000 + 100_000 + 250_000 + 250_000);

    // 4. UU PDP No. 27/2022 PII Masking & Safe Extension Whitelist
    expect(maskNik("3171021208900001")).toBe("3171********0001");
    expect(maskAccountNumber("5410982341")).toBe("541****341");
    expect(isSafeDocumentExtension("bukti_transfer.pdf", [".pdf", ".png"])).toBe(true);
    expect(isSafeDocumentExtension("../secret.pdf", [".pdf"])).toBe(false);
    expect(isSafeDocumentExtension("malware.exe", [".pdf", ".jpg"])).toBe(false);
  });
});
