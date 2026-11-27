import { describe, expect, it } from "vitest";
import {
  buildAutoJournalLines,
  calculateRatShuAllocation,
  calculateSavingsTaxPph42,
  computeArAgingBucket,
  computeBalanceSheet,
  computeIncomeStatement,
  computeTrialBalance,
  type CoaAccountInput,
  type KspCoaMap,
  type RawJournalLineInput,
} from "@/features/accounting/calculations";
import { manualJournalSchema, quickCashTxSchema } from "@/features/accounting/dto";

const MOCK_COA_MAP: KspCoaMap = {
  bankDefault: { code: "1110-02", name: "Bank BCA Operasional KSP" },
  simpananPokok: { code: "3110-02", name: "Simpanan Pokok Anggota (Modal Koperasi)" },
  simpananWajib: { code: "3110-03", name: "Simpanan Wajib Anggota (Modal Koperasi)" },
  simpananSukarela: { code: "2110-03", name: "Hutang Simpanan Sukarela Anggota" },
  biayaBungaSimpanan: { code: "5110-01", name: "Beban Bunga Simpanan Anggota" },
  hutangShu: { code: "2140-01", name: "Hutang Pembagian SHU Anggota" },
  piutangPinjaman: { code: "1130-01", name: "Piutang Pinjaman Anggota" },
  tabunganResiko: { code: "2120-01", name: "Dana Cadangan Tabungan Resiko" },
  pendapatanAdm: { code: "4110-02", name: "Pendapatan Administrasi Pinjaman" },
  pendapatanBunga: { code: "4110-01", name: "Pendapatan Bunga Pinjaman Anggota" },
  pendapatanPenalti: { code: "4120-01", name: "Pendapatan Penalti Pelunasan Dipercepat" },
};

const SAMPLE_COA_LIST: CoaAccountInput[] = [
  {
    code: "1110-02",
    name: "Bank BCA Operasional KSP",
    accountType: "ASET",
    normalBalance: "DEBIT",
    openingBalance: 250_000_000,
  },
  {
    code: "1130-01",
    name: "Piutang Pinjaman Anggota",
    accountType: "ASET",
    normalBalance: "DEBIT",
    openingBalance: 0,
  },
  {
    code: "2110-03",
    name: "Hutang Simpanan Sukarela Anggota",
    accountType: "KEWAJIBAN",
    normalBalance: "KREDIT",
    openingBalance: 15_000_000,
  },
  {
    code: "2120-01",
    name: "Dana Cadangan Tabungan Resiko",
    accountType: "KEWAJIBAN",
    normalBalance: "KREDIT",
    openingBalance: 0,
  },
  {
    code: "3110-01",
    name: "Modal Penyertaan & Cadangan Koperasi",
    accountType: "EKUITAS",
    normalBalance: "KREDIT",
    openingBalance: 200_000_000,
  },
  {
    code: "3110-02",
    name: "Simpanan Pokok Anggota (Modal Koperasi)",
    accountType: "EKUITAS",
    normalBalance: "KREDIT",
    openingBalance: 35_000_000,
  },
  {
    code: "4110-01",
    name: "Pendapatan Bunga Pinjaman Anggota",
    accountType: "PENDAPATAN",
    normalBalance: "KREDIT",
    openingBalance: 0,
  },
  {
    code: "4110-02",
    name: "Pendapatan Administrasi Pinjaman",
    accountType: "PENDAPATAN",
    normalBalance: "KREDIT",
    openingBalance: 0,
  },
  {
    code: "5210-02",
    name: "Beban Listrik, Air & Internet",
    accountType: "BEBAN",
    normalBalance: "DEBIT",
    openingBalance: 0,
  },
];

describe("KSP Accounting — Auto-Journal Builder & Financial Statements", () => {
  it("builds balanced journal lines for all 6 KSP operational events", () => {
    const events = [
      buildAutoJournalLines(
        {
          kind: "SAVINGS_CONFIRMED",
          savingsType: "POKOK",
          direction: "SETORAN",
          amount: 500_000,
          memberName: "Banyu Pratama",
        },
        MOCK_COA_MAP
      ),
      buildAutoJournalLines(
        {
          kind: "LOAN_DISBURSED",
          approvedAmount: 24_000_000,
          adminFee: 240_000,
          riskSavings: 120_000,
          disbursedAmount: 23_640_000,
          memberName: "Lulu Kartika",
          transactionCode: "SP2026100002",
        },
        MOCK_COA_MAP
      ),
      buildAutoJournalLines(
        {
          kind: "INSTALLMENT_CONFIRMED",
          principalAmount: 2_000_000,
          interestAmount: 200_000,
          totalAmount: 2_200_000,
          installmentNumber: 1,
          memberName: "Lulu Kartika",
        },
        MOCK_COA_MAP
      ),
      buildAutoJournalLines(
        {
          kind: "SETTLEMENT_CONFIRMED",
          remainingAmount: 18_000_000,
          penaltyAmount: 540_000,
          totalPayment: 18_540_000,
          memberName: "Lulu Kartika",
        },
        MOCK_COA_MAP
      ),
      buildAutoJournalLines(
        {
          kind: "WITHDRAWAL_DISBURSED",
          savingsType: "SUKARELA",
          amount: 750_000,
          memberName: "Raka Nugraha",
        },
        MOCK_COA_MAP
      ),
      buildAutoJournalLines(
        {
          kind: "SHU_CONFIRMED",
          amount: 3_250_000,
          fiscalYear: 2025,
          memberName: "Lulu Kartika",
        },
        MOCK_COA_MAP
      ),
    ];

    for (const lines of events) {
      const sumDebit = lines.reduce((s, l) => s + l.debit, 0);
      const sumCredit = lines.reduce((s, l) => s + l.credit, 0);
      expect(sumDebit).toBeGreaterThan(0);
      expect(sumDebit).toBe(sumCredit);
    }
  });

  it("computes strictly balanced Trial Balance, Laba Rugi (PHU), and Neraca", () => {
    const loanDisburseLines = buildAutoJournalLines(
      {
        kind: "LOAN_DISBURSED",
        approvedAmount: 24_000_000,
        adminFee: 240_000,
        riskSavings: 120_000,
        disbursedAmount: 23_640_000,
        memberName: "Lulu Kartika",
        transactionCode: "SP2026100002",
      },
      MOCK_COA_MAP
    );

    const installmentLines = buildAutoJournalLines(
      {
        kind: "INSTALLMENT_CONFIRMED",
        principalAmount: 2_000_000,
        interestAmount: 200_000,
        totalAmount: 2_200_000,
        installmentNumber: 1,
        memberName: "Lulu Kartika",
      },
      MOCK_COA_MAP
    );

    const expenseLines: RawJournalLineInput[] = [
      { accountCode: "5210-02", debit: 150_000, credit: 0 },
      { accountCode: "1110-02", debit: 0, credit: 150_000 },
    ];

    const allLines: RawJournalLineInput[] = [
      ...loanDisburseLines,
      ...installmentLines,
      ...expenseLines,
    ];

    const tb = computeTrialBalance(SAMPLE_COA_LIST, allLines);
    expect(tb.isBalanced).toBe(true);
    expect(tb.totalEndingDebit).toBe(tb.totalEndingCredit);

    const income = computeIncomeStatement(tb.rows);
    expect(income.totalRevenue).toBe(440_000); // 240k adm + 200k bunga
    expect(income.totalExpense).toBe(150_000);
    expect(income.netShu).toBe(290_000);

    const bs = computeBalanceSheet(tb.rows, income.netShu);
    expect(bs.isBalanced).toBe(true);
    expect(bs.totalAssets).toBe(bs.totalLiabilitiesAndEquity);
  });

  it("classifies AR loan installment aging buckets accurately", () => {
    expect(computeArAgingBucket("2026-11-30", "2026-11-26")).toBe("BELUM_JATUH_TEMPO");
    expect(computeArAgingBucket("2026-11-10", "2026-11-26")).toBe("MENUNGGAK_1_30");
    expect(computeArAgingBucket("2026-10-10", "2026-11-26")).toBe("MENUNGGAK_31_60");
    expect(computeArAgingBucket("2026-08-15", "2026-11-26")).toBe("MENUNGGAK_LEBIH_60");
  });

  it("enforces balanced debit/credit in manualJournalSchema and validates quickCashTxSchema", () => {
    const unbalanced = manualJournalSchema.safeParse({
      entryDate: "2026-11-26",
      description: "Jurnal tidak seimbang",
      lines: [
        { accountCode: "5210-02", debit: 500_000, credit: 0 },
        { accountCode: "1110-02", debit: 0, credit: 400_000 },
      ],
    });
    expect(unbalanced.success).toBe(false);

    const balanced = manualJournalSchema.safeParse({
      entryDate: "2026-11-26",
      description: "Jurnal penyesuaian biaya admin bank",
      lines: [
        { accountCode: "5210-05", debit: 25_000, credit: 0 },
        { accountCode: "1110-02", debit: 0, credit: 25_000 },
      ],
    });
    expect(balanced.success).toBe(true);

    const quickCash = quickCashTxSchema.safeParse({
      direction: "CASH_OUT",
      entryDate: "2026-11-26",
      cashBankCoaCode: "1110-01",
      counterCoaCode: "5210-02",
      amount: "350000",
      description: "Pembayaran tagihan internet kantor KSP",
    });
    expect(quickCash.success).toBe(true);
  });

  it("computes PP 15/2009 PPh Final 4(2) savings interest tax and RAT SHU allocations accurately", () => {
    expect(calculateSavingsTaxPph42(150_000)).toBe(0);
    expect(calculateSavingsTaxPph42(240_000)).toBe(0);
    expect(calculateSavingsTaxPph42(300_000)).toBe(30_000);

    const rat = calculateRatShuAllocation({
      netShu: 100_000_000,
      jasaModalPercent: 25,
      jasaUsahaPercent: 30,
      members: [
        {
          memberId: "m-1",
          nip: "NIP001",
          memberName: "Banyu",
          echelonId: "ech-1",
          modalBalance: 6_000_000,
          loanInterestPaid: 2_000_000,
        },
        {
          memberId: "m-2",
          nip: "NIP002",
          memberName: "Lulu",
          echelonId: "ech-2",
          modalBalance: 4_000_000,
          loanInterestPaid: 8_000_000,
        },
      ],
    });

    expect(rat.jasaModalPool).toBe(25_000_000);
    expect(rat.jasaUsahaPool).toBe(30_000_000);
    expect(rat.reserveAndOtherPool).toBe(45_000_000);
    expect(rat.allocations).toHaveLength(2);
    expect(rat.allocations[0]?.jasaModalAmount).toBe(15_000_000);
    expect(rat.allocations[0]?.jasaUsahaAmount).toBe(6_000_000);
    expect(rat.allocations[0]?.totalShuAmount).toBe(21_000_000);
    expect(rat.allocations[1]?.jasaModalAmount).toBe(10_000_000);
    expect(rat.allocations[1]?.jasaUsahaAmount).toBe(24_000_000);
    expect(rat.allocations[1]?.totalShuAmount).toBe(34_000_000);
  });
});
