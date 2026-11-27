import React from "react";
import { requirePermission } from "@/lib/auth/context";
import { getAllAccountMappings, AccountMappingView } from "@/features/settings";
import { getChartOfAccounts } from "@/features/accounting/service";

export default async function SettingPemetaanAkunPage() {
  await requirePermission("settings.manage");
  const [mappings, coaAccounts] = await Promise.all([
    getAllAccountMappings(),
    getChartOfAccounts(),
  ]);

  return <AccountMappingView initialMappings={mappings} coaAccounts={coaAccounts} />;
}
