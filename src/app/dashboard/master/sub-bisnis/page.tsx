import React from "react";
import { requirePermission, hasPermission } from "@/lib/auth/context";
import {
  getSubBusinessUnitsWithParent,
  getBusinessUnits,
  MasterCrudView,
} from "@/features/master-data";

export default async function MasterSubBisnisPage() {
  const session = await requirePermission("master.org.read");
  const canManage = hasPermission(session, "master.org.manage");
  const [subBusinessUnits, businessUnits] = await Promise.all([
    getSubBusinessUnitsWithParent(),
    getBusinessUnits(),
  ]);

  return (
    <MasterCrudView
      kind="subBusinessUnit"
      breadcrumb="Master Data / Sub Unit Bisnis"
      title="Sub Unit Bisnis"
      description="Kelola sub unit bisnis dan keterkaitannya dengan unit bisnis induk."
      canManage={canManage}
      subBusinessUnits={subBusinessUnits}
      businessUnits={businessUnits}
    />
  );
}
