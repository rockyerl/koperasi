import React from "react";
import { requirePermission, hasPermission } from "@/lib/auth/context";
import { getAllInstallments, InstallmentsView } from "@/features/loans";

export default async function PinjamanCicilanPage() {
  const session = await requirePermission("loans.read");
  const canConfirm = hasPermission(session, "loans.confirm");
  const installments = await getAllInstallments();

  return <InstallmentsView installments={installments} canConfirm={canConfirm} />;
}
