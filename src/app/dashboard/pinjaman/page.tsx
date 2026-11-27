import React from "react";
import { requirePermission, hasPermission } from "@/lib/auth/context";
import { getAllLoans, getAllInstallments, LoanMonitorView } from "@/features/loans";
import { getMembersWithDetails } from "@/features/master-data";

export default async function MonitorPinjamanPage() {
  const session = await requirePermission("loans.read");
  const canCreate = hasPermission(session, "loans.confirm");
  const [loans, installments, members] = await Promise.all([
    getAllLoans(),
    getAllInstallments(),
    getMembersWithDetails(),
  ]);

  return (
    <LoanMonitorView
      loans={loans}
      installments={installments}
      members={members}
      canCreate={canCreate}
    />
  );
}
