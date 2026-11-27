import { z } from "zod";

export const interestItemSchema = z.object({
  id: z.string().min(1),
  interestType: z.enum(["FLAT", "EFEKTIF", "PROGRESIF"]),
  ratePercent: z.coerce
    .number()
    .min(0, "Besar bunga minimal 0%")
    .max(
      24,
      "Sesuai Permenkop UKM No. 8/2023 Pasal 27 ayat (3), suku bunga maksimal 24% per tahun"
    ),
});

export const accountMappingItemSchema = z.object({
  id: z.string().min(1),
  accountCode: z.string().trim().min(2, "Kode akun wajib diisi").max(40),
  accountName: z.string().trim().min(2, "Nama akun wajib diisi").max(120),
});
