import React from "react";
import { requirePermission, hasPermission } from "@/lib/auth/context";
import { getFinancialReports } from "@/features/accounting/service";
import { FinancialReportView } from "@/features/accounting/components/financial-report-view";

export default async function AkuntansiPerubahanEkuitasPage() {
  const session = await requirePermission("accounting.read");
  const canManage = hasPermission(session, "accounting.manage");
  const reports = await getFinancialReports();

  return (
    <FinancialReportView
      mode="EQUITY_CHANGES"
      trialBalance={reports.trialBalance}
      incomeStatement={reports.incomeStatement}
      balanceSheet={reports.balanceSheet}
      equityChanges={reports.equityChanges}
      cashFlow={reports.cashFlow}
      periods={reports.periods}
      canManage={canManage}
    />
  );
}
