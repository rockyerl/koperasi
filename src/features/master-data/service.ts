import { db } from "@/db";
import {
  cooperativeProfile,
  businessUnits,
  subBusinessUnits,
  echelons,
  members,
  type CooperativeProfile,
} from "@/db/schema";
import { asc, eq } from "drizzle-orm";
import { requestCache } from "@/lib/cache";

export interface SubBusinessUnitRow {
  id: string;
  name: string;
  businessUnitId: string | null;
  businessUnitName: string;
  isActive: boolean;
}

export interface MemberRow {
  id: string;
  nip: string;
  nik: string;
  name: string;
  position: string;
  echelonId: string;
  echelonName: string;
  businessUnitId: string | null;
  businessUnitName: string;
  email: string;
  bankName: string;
  bankAccountNumber: string;
  bankAccountHolder: string;
  monthlySalary: number;
  isRelatedParty: boolean;
  pdpConsentAt: Date | null;
  invitationStatus: string;
  status: string;
  joinedAt: string;
}

export const getCooperativeProfile = requestCache(async (): Promise<CooperativeProfile> => {
  const [profile] = await db.select().from(cooperativeProfile).limit(1);
  if (profile) return profile;
  return {
    id: "coop-main",
    code: "KSP-SIKO-01",
    name: "Koperasi Simpan Pinjam SIKO",
    bankName: "BCA",
    accountNumber: "101-0023-4401",
    address: "",
    phone: "",
    email: "",
    updatedAt: new Date(),
  };
});

export const getBusinessUnits = requestCache(async () => {
  return db.select().from(businessUnits).orderBy(asc(businessUnits.name));
});

export async function getSubBusinessUnitsWithParent(): Promise<SubBusinessUnitRow[]> {
  const rows = await db
    .select({
      id: subBusinessUnits.id,
      name: subBusinessUnits.name,
      businessUnitId: subBusinessUnits.businessUnitId,
      businessUnitName: businessUnits.name,
      isActive: subBusinessUnits.isActive,
    })
    .from(subBusinessUnits)
    .leftJoin(businessUnits, eq(subBusinessUnits.businessUnitId, businessUnits.id))
    .orderBy(asc(subBusinessUnits.name));

  return rows.map((r) => ({
    ...r,
    businessUnitName: r.businessUnitName ?? "-",
  }));
}

export const getEchelons = requestCache(async () => {
  return db.select().from(echelons).orderBy(asc(echelons.name));
});

export async function getMembersWithDetails(): Promise<MemberRow[]> {
  const rows = await db
    .select({
      id: members.id,
      nip: members.nip,
      nik: members.nik,
      name: members.name,
      position: members.position,
      echelonId: members.echelonId,
      echelonName: echelons.name,
      businessUnitId: members.businessUnitId,
      businessUnitName: businessUnits.name,
      email: members.email,
      bankName: members.bankName,
      bankAccountNumber: members.bankAccountNumber,
      bankAccountHolder: members.bankAccountHolder,
      monthlySalary: members.monthlySalary,
      isRelatedParty: members.isRelatedParty,
      pdpConsentAt: members.pdpConsentAt,
      invitationStatus: members.invitationStatus,
      status: members.status,
      joinedAt: members.joinedAt,
    })
    .from(members)
    .leftJoin(echelons, eq(members.echelonId, echelons.id))
    .leftJoin(businessUnits, eq(members.businessUnitId, businessUnits.id))
    .orderBy(asc(members.nip));

  return rows.map((r) => ({
    ...r,
    isRelatedParty: Boolean(r.isRelatedParty),
    echelonName: r.echelonName ?? "-",
    businessUnitName: r.businessUnitName ?? "-",
  }));
}
