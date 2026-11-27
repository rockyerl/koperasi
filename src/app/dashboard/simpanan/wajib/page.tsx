import React from "react";
import { requirePermission, hasPermission } from "@/lib/auth/context";
import { getSavingsTransactionsByTypes, SavingsTableView } from "@/features/savings";
import { getMembersWithDetails } from "@/features/master-data";

export default async function SimpananWajibPage() {
  const session = await requirePermission("savings.read");
  const canConfirm = hasPermission(session, "savings.confirm");
  const [rows, members] = await Promise.all([
    getSavingsTransactionsByTypes(["WAJIB"]),
    getMembersWithDetails(),
  ]);

  return (
    <SavingsTableView
      breadcrumb="Simpanan / Wajib"
      title="Simpanan Wajib"
      savingsLabel="Simpanan Wajib"
      defaultSavingsType="WAJIB"
      enablePayrollGenerator
      members={members}
      initialRows={rows}
      canConfirm={canConfirm}
    />
  );
}
