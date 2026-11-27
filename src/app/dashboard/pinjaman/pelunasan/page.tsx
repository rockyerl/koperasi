import React from "react";
import { requirePermission, hasPermission } from "@/lib/auth/context";
import { getAllSettlements, SettlementsView } from "@/features/loans";

export default async function PinjamanPelunasanPage() {
  const session = await requirePermission("loans.read");
  const canConfirm = hasPermission(session, "loans.confirm");
  const settlements = await getAllSettlements();

  return <SettlementsView settlements={settlements} canConfirm={canConfirm} />;
}
