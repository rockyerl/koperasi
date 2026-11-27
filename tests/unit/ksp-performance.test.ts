import { describe, expect, it } from "vitest";
import { getTableConfig } from "drizzle-orm/sqlite-core";
import {
  auditLogs,
  journalEntries,
  journalLines,
  loanInstallments,
  loans,
  navigationMenus,
  savingsTransactions,
} from "@/db/schema";
import { requestCache } from "@/lib/cache";
import { formatCurrency, formatDate, formatShortDate } from "@/lib/utils";

describe("KSP Multi-Layer Performance & Schema Index Invariants", () => {
  it("declares workload-driven B-tree indexes on all high-cardinality KSP tables", () => {
    const getIndexNames = (table: Parameters<typeof getTableConfig>[0]) =>
      getTableConfig(table).indexes.map((idx) => idx.config.name);

    expect(getIndexNames(savingsTransactions)).toEqual(
      expect.arrayContaining([
        "idx_savings_type_date",
        "idx_savings_member_status",
        "idx_savings_status_dir",
      ])
    );
    expect(getIndexNames(loans)).toEqual(
      expect.arrayContaining(["idx_loans_status_date", "idx_loans_member_status"])
    );
    expect(getIndexNames(loanInstallments)).toEqual(
      expect.arrayContaining(["idx_inst_loan_status_due", "idx_inst_due_num"])
    );
    expect(getIndexNames(journalEntries)).toEqual(
      expect.arrayContaining(["idx_jrn_date_created", "idx_jrn_period", "idx_jrn_source_type"])
    );
    expect(getIndexNames(journalLines)).toEqual(
      expect.arrayContaining(["idx_jline_journal", "idx_jline_account"])
    );
    expect(getIndexNames(navigationMenus)).toContain("idx_nav_active_sort");
    expect(getIndexNames(auditLogs)).toContain("idx_audit_created_at");
  });

  it("formats thousands of currency and date cells rapidly via singleton Intl formatters", () => {
    const start = performance.now();
    for (let i = 0; i < 2000; i++) {
      formatCurrency(1_250_000 + i);
      formatShortDate("2026-11-26");
      formatDate(1795698000000);
    }
    const elapsedMs = performance.now() - start;

    expect(elapsedMs).toBeLessThan(500);
    expect(formatCurrency(null)).toContain("0");
    expect(formatShortDate(null)).toBe("-");
    expect(formatShortDate("not-a-date")).toBe("not-a-date");
    expect(formatDate(undefined)).toBe("-");
  });

  it("wraps async service functions cleanly via requestCache without corrupting arguments", async () => {
    let invocations = 0;
    const fn = requestCache(async (multiplier: number) => {
      invocations += 1;
      return multiplier * 25;
    });

    const first = await fn(4);
    const second = await fn(6);
    expect(first).toBe(100);
    expect(second).toBe(150);
    expect(invocations).toBeGreaterThanOrEqual(2);
  });
});
