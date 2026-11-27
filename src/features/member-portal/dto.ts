import { z } from "zod";

export const sixDigitPinSchema = z
  .string()
  .trim()
  .regex(/^\d{6}$/, "PIN transaksi wajib terdiri dari tepat 6 digit angka");

export const memberSavingsDepositSchema = z.object({
  type: z.enum(["SUKARELA_TRANSFER", "WAJIB"], {
    message: "Pilih jenis simpanan yang valid",
  }),
  amount: z.coerce
    .number()
    .int("Nominal harus bilangan bulat")
    .min(10_000, "Nominal setoran minimal Rp 10.000")
    .max(500_000_000, "Nominal melebihi batas transaksi tunggal"),
  consentAccepted: z.literal(true, {
    message: "Anda wajib menyetujui Ketentuan Layanan dan Kebijakan Privasi SIKO",
  }),
  notes: z.string().trim().max(200).optional().default(""),
});

export const memberWithdrawalRequestSchema = z.object({
  amount: z.coerce
    .number()
    .int("Nominal harus bilangan bulat")
    .min(50_000, "Nominal penarikan minimal Rp 50.000")
    .max(500_000_000, "Nominal penarikan melebihi batas maksimal"),
  bankAccountId: z.string().trim().min(1, "Pilih rekening bank tujuan pencairan"),
  pin: sixDigitPinSchema,
  consentAccepted: z.literal(true, {
    message: "Anda wajib menyetujui Ketentuan Layanan dan Kebijakan Privasi SIKO",
  }),
});

export const memberLoanApplicationSchema = z.object({
  requestedAmount: z.coerce
    .number()
    .int("Nominal pinjaman harus bilangan bulat")
    .min(500_000, "Plafon pengajuan pinjaman minimal Rp 500.000")
    .max(500_000_000, "Plafon melebihi batas pengajuan mandiri"),
  tenorMonths: z.coerce
    .number()
    .int()
    .min(1, "Tenor minimal 1 bulan")
    .max(60, "Tenor maksimal 60 bulan"),
  bankAccountId: z.string().trim().min(1, "Pilih rekening bank pencairan"),
  purpose: z
    .string()
    .trim()
    .min(3, "Tujuan penggunaan pinjaman wajib diisi")
    .max(200, "Tujuan penggunaan terlalu panjang"),
  pin: sixDigitPinSchema,
  consentAccepted: z.literal(true, {
    message: "Anda wajib menyetujui Ketentuan Layanan dan Kebijakan Privasi SIKO",
  }),
});

export const memberEarlySettlementSchema = z.object({
  loanId: z.string().trim().min(1, "Pilih pinjaman aktif yang ingin dilunasi"),
  bankAccountId: z.string().trim().min(1, "Pilih rekening bank pembayaran"),
  pin: sixDigitPinSchema,
});

export const updateMemberPersonalProfileSchema = z.object({
  maritalStatus: z
    .enum(["Belum Kawin", "Kawin", "Cerai Hidup", "Cerai Mati"])
    .optional()
    .default("Kawin"),
  religion: z
    .enum(["Islam", "Kristen", "Katolik", "Hindu", "Buddha", "Konghucu"])
    .optional()
    .default("Islam"),
  address: z.string().trim().min(5, "Alamat domisili minimal 5 karakter").max(250),
  phone: z
    .string()
    .trim()
    .regex(/^[0-9+ -]{9,18}$/, "Format nomor telepon tidak valid"),
});

export const addMemberBankAccountSchema = z.object({
  bankName: z.enum(["BCA", "Mandiri", "BRI", "BNI", "BSI", "BTN", "CIMB Niaga", "Permata"], {
    message: "Pilih nama bank yang didukung",
  }),
  accountNumber: z
    .string()
    .trim()
    .regex(/^[0-9]{6,20}$/, "Nomor rekening harus berupa 6 sampai 20 digit angka"),
  accountHolder: z
    .string()
    .trim()
    .min(3, "Nama pemilik rekening minimal 3 karakter")
    .max(100, "Nama pemilik rekening terlalu panjang"),
});

export const setupOrChangePinSchema = z
  .object({
    currentCredential: z
      .string()
      .min(1, "Masukkan PIN lama atau kata sandi akun Anda untuk verifikasi"),
    newPin: sixDigitPinSchema,
    confirmPin: sixDigitPinSchema,
  })
  .refine((data) => data.newPin === data.confirmPin, {
    message: "Konfirmasi PIN baru tidak cocok",
    path: ["confirmPin"],
  });

export const changeMemberPasswordSchema = z
  .object({
    currentPassword: z.string().min(1, "Kata sandi saat ini wajib diisi"),
    newPassword: z.string().min(8, "Kata sandi baru minimal 8 karakter"),
    confirmPassword: z.string().min(8, "Konfirmasi kata sandi minimal 8 karakter"),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: "Konfirmasi kata sandi baru tidak sama",
    path: ["confirmPassword"],
  });
