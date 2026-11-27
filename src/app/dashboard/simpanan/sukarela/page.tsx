import React from "react";
import { requirePermission, hasPermission } from "@/lib/auth/context";
import { getSavingsTransactionsByTypes, SavingsTableView } from "@/features/savings";
import { getMembersWithDetails } from "@/features/master-data";

export default async function SimpananSukarelaPage() {
  const session = await requirePermission("savings.read");
  const canConfirm = hasPermission(session, "savings.confirm");
  const [rows, members] = await Promise.all([
    getSavingsTransactionsByTypes(["SUKARELA_PAYROLL", "SUKARELA_TRANSFER"]),
    getMembersWithDetails(),
  ]);

  return (
    <SavingsTableView
      breadcrumb="Simpanan / Sukarela"
      title="Simpanan Sukarela"
      savingsLabel="Simpanan Sukarela"
      showSukarelaSubTabs
      defaultSavingsType="SUKARELA_TRANSFER"
      enablePayrollGenerator
      members={members}
      initialRows={rows}
      canConfirm={canConfirm}
    />
  );
}
