import { describe, it, expect } from "vitest";
import { calculateLoanSimulation, calculateEarlySettlement } from "@/features/loans/calculations";

describe("SIKO Loan Simulation & Early Settlement Calculations", () => {
  it("computes loan simulation accurately matching Figma SIKO example", () => {
    const sim = calculateLoanSimulation({
      principal: 100_000_000,
      tenorMonths: 48,
      annualInterestRate: 5,
      adminFeeRate: 0.01,
      riskSavingsRate: 0.005,
      startDate: "2026-07-01",
    });

    expect(sim.adminFee).toBe(1_000_000);
    expect(sim.riskSavings).toBe(500_000);
    expect(sim.totalInterest).toBe(20_000_000);
    expect(sim.totalPayable).toBe(120_000_000);
    expect(sim.monthlyInstallment).toBe(2_500_000);
    expect(sim.disbursedAmount).toBe(98_500_000);
    expect(sim.schedule).toHaveLength(48);
    expect(sim.schedule[0]?.period).toBe(1);
    expect(sim.schedule[47]?.period).toBe(48);
  });

  it("computes early settlement with 3% penalty accurately matching Figma SIKO example", () => {
    const res = calculateEarlySettlement({
      remainingAmount: 600_000,
      penaltyRate: 3,
    });

    expect(res.penaltyAmount).toBe(18_000);
    expect(res.totalPayment).toBe(618_000);
  });

  it("guards against negative inputs safely", () => {
    const sim = calculateLoanSimulation({
      principal: -500_000,
      tenorMonths: 0,
      annualInterestRate: -2,
    });
    expect(sim.principal).toBe(0);
    expect(sim.tenorMonths).toBe(1);
    expect(sim.totalPayable).toBe(0);
    expect(sim.schedule).toHaveLength(1);
  });
});
