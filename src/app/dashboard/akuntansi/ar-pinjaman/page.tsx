import React from "react";
import { requirePermission, hasPermission } from "@/lib/auth/context";
import { getArPinjamanSummary } from "@/features/accounting/service";
import { ArPinjamanView } from "@/features/accounting/components/ar-pinjaman-view";

export default async function AkuntansiArPinjamanPage() {
  const session = await requirePermission("accounting.read");
  const canManage = hasPermission(session, "accounting.manage");
  const summary = await getArPinjamanSummary();

  return <ArPinjamanView summary={summary} canManage={canManage} />;
}
