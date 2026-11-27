import { z } from "zod";
import { isSafeDocumentExtension } from "@/lib/utils";

const SAFE_PROOF_EXTS = [".pdf", ".jpg", ".jpeg", ".png"];

export const reviseLoanSchema = z.object({
  loanId: z.string().min(1),
  revisedAmount: z.coerce.number().int().positive("Nominal revisi harus lebih dari 0"),
  tenorMonths: z.coerce.number().int().min(1, "Periode minimal 1 bulan").max(120),
  interestMethod: z.enum(["FLAT", "EFEKTIF"]).optional(),
  reviewNote: z.string().trim().max(300).optional(),
});

export const uploadLoanTransferSchema = z.object({
  loanId: z.string().min(1),
  sourceAccount: z.string().trim().min(3, "Rekening asal wajib diisi"),
  transferProofRef: z
    .string()
    .trim()
    .min(3, "Bukti transfer wajib diunggah")
    .refine(
      (f) => isSafeDocumentExtension(f, SAFE_PROOF_EXTS),
      "Bukti transfer wajib berformat .pdf, .jpg, .jpeg, atau .png"
    ),
});

export const uploadWithdrawalTransferSchema = z.object({
  withdrawalId: z.string().min(1),
  transferProofRef: z
    .string()
    .trim()
    .min(3, "Bukti transfer wajib diunggah")
    .refine(
      (f) => isSafeDocumentExtension(f, SAFE_PROOF_EXTS),
      "Bukti transfer wajib berformat .pdf, .jpg, .jpeg, atau .png"
    ),
});

export const createWithdrawalRequestSchema = z.object({
  memberId: z.string().min(1, "Anggota wajib dipilih"),
  savingsType: z.enum(["POKOK", "WAJIB", "SUKARELA"]),
  amount: z.coerce.number().int().positive("Nominal penarikan harus lebih dari 0"),
});

export const reviseSettlementSchema = z.object({
  settlementId: z.string().min(1),
  remainingAmount: z.coerce.number().int().min(0, "Sisa pembayaran tidak valid"),
  penaltyRate: z.coerce.number().min(0).max(24),
  periodRange: z.string().trim().min(1, "Jangka periode wajib diisi"),
});

export const editSettlementTotalSchema = z.object({
  settlementId: z.string().min(1),
  totalPayment: z.coerce.number().int().positive("Total pelunasan harus lebih dari 0"),
});
