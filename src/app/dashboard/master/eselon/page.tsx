import React from "react";
import { requirePermission, hasPermission } from "@/lib/auth/context";
import { getEchelons, MasterCrudView } from "@/features/master-data";

export default async function MasterEselonPage() {
  const session = await requirePermission("master.org.read");
  const canManage = hasPermission(session, "master.org.manage");
  const echelons = await getEchelons();

  return (
    <MasterCrudView
      kind="echelon"
      breadcrumb="Master Data / Eselon"
      title="Eselon"
      description="Kelola tingkatan eselon anggota beserta nominal potongan simpanan wajib dan sukarela."
      canManage={canManage}
      echelons={echelons}
    />
  );
}
