import { z } from "zod";

export const loginSchema = z.object({
  email: z.string().trim().email("Format email tidak valid").toLowerCase(),
  password: z.string().min(1, "Password wajib diisi"),
});

export const unifiedLoginSchema = z.object({
  identifier: z
    .string()
    .trim()
    .min(3, "Nomor anggota atau email wajib diisi")
    .refine(
      (val) => {
        if (val.includes("@")) {
          return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val);
        }
        return /^[0-9A-Za-z._-]{4,30}$/.test(val) && /\d/.test(val);
      },
      { message: "Masukkan Nomor Anggota (NIP) atau format email yang valid" }
    )
    .transform((val) => (val.includes("@") ? val.toLowerCase() : val)),
  password: z.string().min(1, "Kata sandi wajib diisi"),
});

export type LoginInput = z.infer<typeof loginSchema>;
export type UnifiedLoginInput = z.infer<typeof unifiedLoginSchema>;
