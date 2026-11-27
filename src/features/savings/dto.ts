import { z } from "zod";

export const addShuSchema = z.object({
  memberId: z.string().min(1, "Anggota wajib dipilih"),
  fiscalYear: z.coerce.number().int().min(2020, "Tahun tidak valid").max(2100),
  amount: z.coerce.number().int().positive("Nominal SHU harus lebih dari 0"),
});

export const confirmIdsSchema = z.object({
  ids: z.array(z.string().min(1)).min(1, "Pilih minimal satu transaksi untuk dikonfirmasi"),
});

export const createManualSavingsSchema = z.object({
  memberId: z.string().min(1, "Anggota wajib dipilih"),
  type: z.enum(["POKOK", "WAJIB", "SUKARELA_PAYROLL", "SUKARELA_TRANSFER"]),
  amount: z.coerce.number().int().positive("Nominal setoran harus lebih dari 0"),
  transactionDate: z.string().min(8, "Tanggal transaksi wajib diisi"),
  autoConfirm: z.boolean().default(true),
  notes: z.string().trim().max(250).optional(),
});

export const generatePayrollBillingSchema = z.object({
  periodMonth: z.string().regex(/^\d{4}-\d{2}$/, "Format bulan wajib YYYY-MM"),
});

export const generateAutoShuSchema = z.object({
  fiscalYear: z.coerce.number().int().min(2020).max(2100),
  jasaModalPercent: z.coerce.number().min(0).max(100).default(25),
  jasaUsahaPercent: z.coerce.number().min(0).max(100).default(30),
});

export type AddShuInput = z.infer<typeof addShuSchema>;
