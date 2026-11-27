import React from "react";
import { requirePermission, hasPermission } from "@/lib/auth/context";
import { getCashBankSummary } from "@/features/accounting/service";
import { CashBankView } from "@/features/accounting/components/cash-bank-view";

export default async function AkuntansiKasBankPage() {
  const session = await requirePermission("accounting.read");
  const canManage = hasPermission(session, "accounting.manage");
  const data = await getCashBankSummary();

  return (
    <CashBankView
      accounts={data.accounts}
      coas={data.coas}
      recentCashJournals={data.recentCashJournals}
      totalCashBankBalance={data.totalCashBankBalance}
      canManage={canManage}
    />
  );
}
