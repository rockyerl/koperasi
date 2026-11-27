import React from "react";
import { requirePermission } from "@/lib/auth/context";
import { getAllLoans, getAllLoanDocuments } from "@/features/loans";
import { getKspPrudentialMetrics } from "@/features/accounting/service";
import { LoanApprovalView } from "@/features/approvals";

export default async function ApprovalPinjamanPage() {
  await requirePermission("approvals.loans");
  const [loans, documents, prudential] = await Promise.all([
    getAllLoans(),
    getAllLoanDocuments(),
    getKspPrudentialMetrics(),
  ]);

  return <LoanApprovalView loans={loans} documents={documents} prudential={prudential} />;
}
