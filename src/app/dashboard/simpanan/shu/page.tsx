import React from "react";
import { requirePermission, hasPermission } from "@/lib/auth/context";
import { getShuDistributions, ShuView } from "@/features/savings";
import { getMembersWithDetails } from "@/features/master-data";

export default async function SimpananShuPage() {
  const session = await requirePermission("savings.read");
  const canConfirm = hasPermission(session, "savings.confirm");
  const [rows, members] = await Promise.all([getShuDistributions(), getMembersWithDetails()]);

  return <ShuView initialRows={rows} members={members} canConfirm={canConfirm} />;
}
