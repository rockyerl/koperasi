import React from "react";
import { requirePermission, hasPermission } from "@/lib/auth/context";
import { getChartOfAccounts } from "@/features/accounting/service";
import { CoaView } from "@/features/accounting/components/coa-view";

export default async function AkuntansiCoaPage() {
  const session = await requirePermission("accounting.read");
  const canManage = hasPermission(session, "accounting.manage");
  const coas = await getChartOfAccounts();

  return <CoaView coas={coas} canManage={canManage} />;
}
