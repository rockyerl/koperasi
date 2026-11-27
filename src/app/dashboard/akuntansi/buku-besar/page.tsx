import React from "react";
import { requirePermission } from "@/lib/auth/context";
import { getGeneralLedgerData } from "@/features/accounting/service";
import { GeneralLedgerView } from "@/features/accounting/components/general-ledger-view";

export default async function AkuntansiBukuBesarPage() {
  await requirePermission("accounting.read");
  const data = await getGeneralLedgerData();

  return <GeneralLedgerView coas={data.coas} ledgerByAccount={data.ledgerByAccount} />;
}
