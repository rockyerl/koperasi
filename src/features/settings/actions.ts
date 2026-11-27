"use server";

import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { interestSettings, accountMappings } from "@/db/schema";
import { requirePermission } from "@/lib/auth/context";
import { logAudit } from "@/lib/audit";
import { interestItemSchema, accountMappingItemSchema } from "./dto";

export interface SettingsActionResult {
  success: boolean;
  message?: string;
  error?: string;
}

export async function saveInterestSettingsAction(
  items: Array<{ id: string; interestType: string; ratePercent: number }>
): Promise<SettingsActionResult> {
  const session = await requirePermission("settings.manage");
  const now = new Date();

  for (const raw of items) {
    const parsed = interestItemSchema.safeParse(raw);
    if (!parsed.success) {
      return {
        success: false,
        error: parsed.error.issues[0]?.message ?? "Data bunga tidak valid",
      };
    }
    await db
      .update(interestSettings)
      .set({
        interestType: parsed.data.interestType,
        ratePercent: parsed.data.ratePercent,
        updatedAt: now,
      })
      .where(eq(interestSettings.id, parsed.data.id));
  }

  await logAudit({
    actorId: session.userId,
    actorEmail: session.email,
    action: "INTEREST_SETTINGS_UPDATED",
    resource: "interest_settings",
    details: { count: items.length, items },
  });

  revalidatePath("/dashboard/settings/bunga-simpanan");
  revalidatePath("/dashboard/settings/bunga-pinjaman");
  return { success: true, message: "Data anda berhasil disimpan!" };
}

export async function saveAccountMappingsAction(
  items: Array<{ id: string; accountCode: string; accountName: string }>
): Promise<SettingsActionResult> {
  const session = await requirePermission("settings.manage");
  const now = new Date();

  for (const raw of items) {
    const parsed = accountMappingItemSchema.safeParse(raw);
    if (!parsed.success) {
      return {
        success: false,
        error: parsed.error.issues[0]?.message ?? "Data pemetaan akun tidak valid",
      };
    }
    await db
      .update(accountMappings)
      .set({
        accountCode: parsed.data.accountCode,
        accountName: parsed.data.accountName,
        updatedAt: now,
      })
      .where(eq(accountMappings.id, parsed.data.id));
  }

  await logAudit({
    actorId: session.userId,
    actorEmail: session.email,
    action: "ACCOUNT_MAPPINGS_UPDATED",
    resource: "account_mappings",
    details: { count: items.length },
  });

  revalidatePath("/dashboard/settings/pemetaan-akun");
  return { success: true, message: "Pemetaan akun berhasil disimpan!" };
}
