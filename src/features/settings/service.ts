import { db } from "@/db";
import { interestSettings, accountMappings } from "@/db/schema";
import { asc, eq } from "drizzle-orm";

export async function getInterestSettingsByScope(scope: "SIMPANAN" | "PINJAMAN") {
  return db
    .select()
    .from(interestSettings)
    .where(eq(interestSettings.scope, scope))
    .orderBy(asc(interestSettings.category));
}

export async function getAllAccountMappings() {
  return db.select().from(accountMappings).orderBy(asc(accountMappings.accountCode));
}
