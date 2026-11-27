import { z } from "zod";

export const coaSchema = z.object({
  id: z.string().optional(),
  code: z.string().trim().min(3, "Kode akun minimal 3 karakter").max(30),
  name: z.string().trim().min(2, "Nama akun minimal 2 karakter").max(120),
  accountType: z.enum(["ASET", "KEWAJIBAN", "EKUITAS", "PENDAPATAN", "BEBAN"]),
  normalBalance: z.enum(["DEBIT", "KREDIT"]),
  openingBalance: z.coerce.number().int().min(0, "Saldo awal tidak boleh negatif"),
  isActive: z.boolean(),
});

export const cashBankAccountSchema = z.object({
  id: z.string().optional(),
  name: z.string().trim().min(2, "Nama kas/bank minimal 2 karakter").max(100),
  bankName: z.string().trim().min(2, "Nama bank wajib diisi").max(50),
  accountNumber: z.string().trim().min(2, "Nomor rekening wajib diisi").max(50),
  coaCode: z.string().min(1, "Akun COA wajib dipilih"),
  purpose: z.string().trim().max(150).default(""),
});

export const quickCashTxSchema = z.object({
  direction: z.enum(["CASH_IN", "CASH_OUT"]),
  entryDate: z.string().min(8, "Tanggal transaksi wajib diisi"),
  cashBankCoaCode: z.string().min(1, "Rekening Kas/Bank wajib dipilih"),
  counterCoaCode: z.string().min(1, "Kategori akun lawan wajib dipilih"),
  amount: z.coerce.number().int().positive("Nominal harus lebih dari Rp 0"),
  description: z.string().trim().min(3, "Keterangan minimal 3 karakter").max(200),
});

export const manualJournalLineSchema = z.object({
  accountCode: z.string().min(1, "Akun wajib dipilih"),
  debit: z.coerce.number().int().min(0),
  credit: z.coerce.number().int().min(0),
  memo: z.string().trim().max(150).optional(),
});

export const manualJournalSchema = z
  .object({
    entryDate: z.string().min(8, "Tanggal jurnal wajib diisi"),
    description: z.string().trim().min(3, "Deskripsi jurnal minimal 3 karakter").max(200),
    lines: z.array(manualJournalLineSchema).min(2, "Jurnal minimal memiliki 2 baris akun"),
  })
  .refine(
    (data) => {
      const totalDebit = data.lines.reduce((s, l) => s + l.debit, 0);
      const totalCredit = data.lines.reduce((s, l) => s + l.credit, 0);
      return totalDebit > 0 && totalDebit === totalCredit;
    },
    { message: "Total Debit dan Total Kredit wajib seimbang dan lebih dari Rp 0" }
  );
