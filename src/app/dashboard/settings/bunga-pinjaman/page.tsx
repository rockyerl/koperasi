import React from "react";
import { requirePermission } from "@/lib/auth/context";
import { getInterestSettingsByScope, InterestSettingsView } from "@/features/settings";

export default async function SettingBungaPinjamanPage() {
  await requirePermission("settings.manage");
  const settings = await getInterestSettingsByScope("PINJAMAN");

  return (
    <InterestSettingsView
      breadcrumb="Setting / Bunga Pinjaman"
      title="Setting Bunga Pinjaman"
      description="Atur kategori perhitungan dan besaran persentase bunga pinjaman anggota koperasi."
      initialSettings={settings}
    />
  );
}
