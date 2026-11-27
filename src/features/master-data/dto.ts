import { z } from "zod";

export const cooperativeProfileSchema = z.object({
  id: z.string().min(1),
  code: z.string().trim().min(2, "Kode koperasi minimal 2 karakter").max(40),
  name: z.string().trim().min(2, "Nama koperasi minimal 2 karakter").max(120),
  bankName: z.string().trim().min(2, "Nama bank wajib diisi").max(50),
  accountNumber: z.string().trim().min(3, "Nomor rekening minimal 3 karakter").max(60),
  address: z.string().trim().max(250).default(""),
  phone: z.string().trim().max(40).default(""),
  email: z.string().trim().email("Format email tidak valid").or(z.literal("")),
});

export const simpleMasterSchema = z.object({
  id: z.string().optional(),
  name: z.string().trim().min(2, "Nama minimal 2 karakter").max(120),
  isActive: z.boolean(),
});

export const subBusinessUnitSchema = z.object({
  id: z.string().optional(),
  name: z.string().trim().min(2, "Nama sub unit bisnis minimal 2 karakter").max(120),
  businessUnitId: z.string().optional().nullable(),
  isActive: z.boolean(),
});

export const echelonSchema = z.object({
  id: z.string().optional(),
  name: z.string().trim().min(2, "Nama eselon minimal 2 karakter").max(120),
  mandatoryDeduction: z.coerce
    .number()
    .int("Harus bilangan bulat")
    .min(0, "Potongan wajib tidak boleh negatif"),
  voluntaryDeduction: z.coerce
    .number()
    .int("Harus bilangan bulat")
    .min(0, "Potongan sukarela tidak boleh negatif"),
  isActive: z.boolean(),
});

export const memberSchema = z.object({
  id: z.string().optional(),
  nip: z.string().trim().min(4, "NIP minimal 4 karakter").max(30),
  nik: z.string().trim().min(8, "NIK minimal 8 karakter").max(30),
  name: z.string().trim().min(2, "Nama anggota minimal 2 karakter").max(120),
  position: z.string().trim().min(2, "Jabatan minimal 2 karakter").max(100),
  echelonId: z.string().min(1, "Eselon wajib dipilih"),
  businessUnitId: z.string().optional().nullable(),
  email: z.string().trim().email("Format email tidak valid"),
  bankName: z.string().trim().min(2, "Nama bank wajib diisi").max(40),
  bankAccountNumber: z.string().trim().min(4, "No. rekening wajib diisi").max(40),
  monthlySalary: z.coerce
    .number()
    .int("Gaji harus bilangan bulat")
    .min(0, "Gaji tidak boleh negatif")
    .default(8000000),
  isRelatedParty: z.boolean().default(false),
  pdpConsent: z.boolean().default(true),
  status: z.enum(["AKTIF", "TIDAK_AKTIF", "DITANGGUHKAN"]),
});

export type CooperativeProfileInput = z.infer<typeof cooperativeProfileSchema>;
export type SimpleMasterInput = z.infer<typeof simpleMasterSchema>;
export type SubBusinessUnitInput = z.infer<typeof subBusinessUnitSchema>;
export type EchelonInput = z.infer<typeof echelonSchema>;
export type MemberInput = z.infer<typeof memberSchema>;
