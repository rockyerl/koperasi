import React from "react";
import { requirePermission, hasPermission } from "@/lib/auth/context";
import { getBusinessUnits, MasterCrudView } from "@/features/master-data";

export default async function MasterUnitBisnisPage() {
  const session = await requirePermission("master.org.read");
  const canManage = hasPermission(session, "master.org.manage");
  const businessUnits = await getBusinessUnits();

  return (
    <MasterCrudView
      kind="businessUnit"
      breadcrumb="Master Data / Unit Bisnis"
      title="Unit Bisnis"
      description="Kelola data master unit bisnis tempat anggota koperasi bertugas."
      canManage={canManage}
      businessUnits={businessUnits}
    />
  );
}
