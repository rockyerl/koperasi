import React from "react";
import { requirePermission } from "@/lib/auth/context";
import { getInterestSettingsByScope, InterestSettingsView } from "@/features/settings";

export default async function SettingBungaSimpananPage() {
  await requirePermission("settings.manage");
  const settings = await getInterestSettingsByScope("SIMPANAN");

  return (
    <InterestSettingsView
      breadcrumb="Setting / Bunga Simpanan"
      title="Setting Bunga Simpanan"
      description="Atur kategori bunga dan persentase bunga untuk Simpanan Pokok, Simpanan Wajib, dan Simpanan Sukarela."
      initialSettings={settings}
    />
  );
}
