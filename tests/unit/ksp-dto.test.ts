import { describe, it, expect } from "vitest";
import { cooperativeProfileSchema, echelonSchema, memberSchema } from "@/features/master-data/dto";
import { addShuSchema } from "@/features/savings/dto";
import { reviseLoanSchema, reviseSettlementSchema } from "@/features/approvals/dto";
import { interestItemSchema, accountMappingItemSchema } from "@/features/settings/dto";

describe("SIKO KSP (Single Branch) DTO Validation Schemas", () => {
  it("validates single-branch cooperative profile and echelon inputs", () => {
    expect(
      cooperativeProfileSchema.safeParse({
        id: "coop-main",
        code: "KSP-SIKO-01",
        name: "Koperasi Simpan Pinjam SIKO",
        bankName: "BCA",
        accountNumber: "101-0023-4401",
        address: "Jl. Merdeka Raya No. 10",
        phone: "0215550199",
        email: "admin@demo-ksp.id",
      }).success
    ).toBe(true);

    expect(
      echelonSchema.safeParse({
        name: "Eselon I",
        mandatoryDeduction: 250000,
        voluntaryDeduction: 100000,
        isActive: true,
      }).success
    ).toBe(true);

    expect(
      echelonSchema.safeParse({
        name: "Eselon Invalid",
        mandatoryDeduction: -10,
        voluntaryDeduction: 0,
        isActive: true,
      }).success
    ).toBe(false);
  });

  it("validates member email and required fields without multi-branch organizationId", () => {
    const valid = memberSchema.safeParse({
      nip: "0020110799",
      nik: "3171021208900099",
      name: "Anggota Uji",
      position: "Staf",
      echelonId: "ech-3",
      businessUnitId: "bu-layanan",
      email: "anggota.uji@demo-ksp.id",
      bankName: "BCA",
      bankAccountNumber: "1234567890",
      status: "AKTIF",
    });
    expect(valid.success).toBe(true);

    const invalidEmail = memberSchema.safeParse({
      nip: "0020110799",
      nik: "3171021208900099",
      name: "Anggota Uji",
      position: "Staf",
      echelonId: "ech-3",
      email: "bukan-email",
      bankName: "BCA",
      bankAccountNumber: "1234567890",
      status: "AKTIF",
    });
    expect(invalidEmail.success).toBe(false);
  });

  it("validates SHU, loan revision, settlement revision, and settings schemas", () => {
    expect(
      addShuSchema.safeParse({ memberId: "mem-001", fiscalYear: 2026, amount: 1500000 }).success
    ).toBe(true);
    expect(
      reviseLoanSchema.safeParse({ loanId: "loan-001", revisedAmount: 25000000, tenorMonths: 24 })
        .success
    ).toBe(true);
    expect(
      reviseSettlementSchema.safeParse({
        settlementId: "settle-1",
        remainingAmount: 600000,
        penaltyRate: 3,
        periodRange: "3 - 5",
      }).success
    ).toBe(true);
    expect(
      interestItemSchema.safeParse({ id: "int-1", interestType: "FLAT", ratePercent: 10.5 }).success
    ).toBe(true);
    expect(
      accountMappingItemSchema.safeParse({
        id: "map-1",
        accountCode: "2110-01",
        accountName: "Hutang Simpanan Pokok",
      }).success
    ).toBe(true);
  });
});
