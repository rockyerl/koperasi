import React from "react";
import { requirePermission, hasPermission } from "@/lib/auth/context";
import { getChartOfAccounts, getJournalEntriesWithLines } from "@/features/accounting/service";
import { JournalView } from "@/features/accounting/components/journal-view";

export default async function AkuntansiJurnalPage() {
  const session = await requirePermission("accounting.read");
  const canManage = hasPermission(session, "accounting.manage");
  const [journals, coas] = await Promise.all([getJournalEntriesWithLines(), getChartOfAccounts()]);

  return <JournalView journals={journals} coas={coas} canManage={canManage} />;
}
