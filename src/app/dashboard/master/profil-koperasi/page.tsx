import React from "react";
import { requirePermission, hasPermission } from "@/lib/auth/context";
import { getCooperativeProfile, CooperativeProfileView } from "@/features/master-data";

export default async function ProfilKoperasiPage() {
  const session = await requirePermission("master.org.read");
  const canManage = hasPermission(session, "master.org.manage");
  const profile = await getCooperativeProfile();

  return <CooperativeProfileView profile={profile} canManage={canManage} />;
}
