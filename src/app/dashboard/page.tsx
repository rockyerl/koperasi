import React from "react";
import { requirePermission } from "@/lib/auth/context";
import { DashboardOverview, getKspDashboardMetrics } from "@/features/dashboard";

export default async function DashboardPage() {
  const session = await requirePermission("dashboard.view");
  const metrics = await getKspDashboardMetrics();

  return <DashboardOverview session={session} metrics={metrics} />;
}
