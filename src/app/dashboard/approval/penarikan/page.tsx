import React from "react";
import { requirePermission } from "@/lib/auth/context";
import { getAllWithdrawalRequests, WithdrawalApprovalView } from "@/features/approvals";
import { getMembersWithDetails } from "@/features/master-data";

export default async function ApprovalPenarikanPage() {
  await requirePermission("approvals.withdrawals");
  const [withdrawals, members] = await Promise.all([
    getAllWithdrawalRequests(),
    getMembersWithDetails(),
  ]);

  return <WithdrawalApprovalView withdrawals={withdrawals} members={members} />;
}
