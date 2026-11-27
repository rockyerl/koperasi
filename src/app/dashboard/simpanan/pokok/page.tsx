import React from "react";
import { requirePermission, hasPermission } from "@/lib/auth/context";
import { getSavingsTransactionsByTypes, SavingsTableView } from "@/features/savings";
import { getMembersWithDetails } from "@/features/master-data";

export default async function SimpananPokokPage() {
  const session = await requirePermission("savings.read");
  const canConfirm = hasPermission(session, "savings.confirm");
  const [rows, members] = await Promise.all([
    getSavingsTransactionsByTypes(["POKOK"]),
    getMembersWithDetails(),
  ]);

  return (
    <SavingsTableView
      breadcrumb="Simpanan / Pokok"
      title="Simpanan Pokok"
      savingsLabel="Simpanan Pokok"
      defaultSavingsType="POKOK"
      members={members}
      initialRows={rows}
      canConfirm={canConfirm}
    />
  );
}
