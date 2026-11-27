import React from "react";
import { requirePermission, hasPermission } from "@/lib/auth/context";
import { getApSimpananSummary } from "@/features/accounting/service";
import { ApSimpananView } from "@/features/accounting/components/ap-simpanan-view";

export default async function AkuntansiApSimpananPage() {
  const session = await requirePermission("accounting.read");
  const canManage = hasPermission(session, "accounting.manage");
  const summary = await getApSimpananSummary();

  return <ApSimpananView summary={summary} canManage={canManage} />;
}
