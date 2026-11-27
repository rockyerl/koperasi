import { z } from "zod";
import { isSafeDocumentExtension } from "@/lib/utils";

export const confirmLoanIdsSchema = z.object({
  ids: z.array(z.string().min(1)).min(1, "Pilih minimal satu item untuk dikonfirmasi"),
});

export const importInstallmentsSchema = z.object({
  paymentDate: z.string().min(8, "Tanggal bayar wajib diisi"),
  fileName: z
    .string()
    .min(1, "File import wajib dipilih")
    .refine(
      (f) => isSafeDocumentExtension(f, [".csv", ".xlsx", ".xls"]),
      "Format berkas wajib .csv, .xlsx, atau .xls"
    ),
  csvContent: z.string().optional(),
});

export const createWalkInLoanSchema = z.object({
  memberId: z.string().min(1, "Anggota wajib dipilih"),
  requestedAmount: z.coerce.number().int().min(500_000, "Minimal pengajuan Rp500.000"),
  tenorMonths: z.coerce
    .number()
    .int()
    .min(1, "Tenor minimal 1 bulan")
    .max(120, "Tenor maksimal 120 bulan"),
  interestMethod: z.enum(["FLAT", "EFEKTIF"]).default("FLAT"),
  annualInterestRate: z.coerce
    .number()
    .min(0, "Suku bunga tidak boleh negatif")
    .max(
      24,
      "Sesuai Pasal 27 ayat (3) Permenkop UKM No. 8/2023, suku bunga pinjaman maksimal 24% per tahun"
    )
    .default(10),
  reviewNote: z.string().trim().max(300).optional(),
});
