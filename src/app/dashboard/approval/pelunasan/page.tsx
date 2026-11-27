import React from "react";
import { requirePermission } from "@/lib/auth/context";
import { getAllSettlements } from "@/features/loans";
import { SettlementApprovalView } from "@/features/approvals";

export default async function ApprovalPelunasanPage() {
  await requirePermission("approvals.settlements");
  const settlements = await getAllSettlements();

  return <SettlementApprovalView settlements={settlements} />;
}
