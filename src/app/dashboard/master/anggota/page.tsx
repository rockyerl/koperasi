import React from "react";
import { requirePermission, hasPermission } from "@/lib/auth/context";
import {
  getMembersWithDetails,
  getBusinessUnits,
  getEchelons,
  MembersView,
} from "@/features/master-data";

export default async function MasterAnggotaPage() {
  const session = await requirePermission("master.members.read");
  const canManage = hasPermission(session, "master.members.manage");

  const [members, businessUnits, echelons] = await Promise.all([
    getMembersWithDetails(),
    getBusinessUnits(),
    getEchelons(),
  ]);

  return (
    <MembersView
      initialMembers={members}
      businessUnits={businessUnits}
      echelons={echelons}
      canManage={canManage}
    />
  );
}
