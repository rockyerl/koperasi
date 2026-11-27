import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

// Module-level singleton ICU formatters to avoid expensive per-cell instantiation
const FULL_DATETIME_FORMATTER = new Intl.DateTimeFormat("id-ID", {
  year: "numeric",
  month: "short",
  day: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

const SHORT_DATE_FORMATTER = new Intl.DateTimeFormat("id-ID", {
  year: "numeric",
  month: "short",
  day: "2-digit",
});

const IDR_CURRENCY_FORMATTER = new Intl.NumberFormat("id-ID", {
  style: "currency",
  currency: "IDR",
  maximumFractionDigits: 0,
});

export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}

export function formatDate(timestamp: number | Date | null | undefined): string {
  if (!timestamp) return "-";
  const date = typeof timestamp === "number" ? new Date(timestamp) : timestamp;
  return FULL_DATETIME_FORMATTER.format(date);
}

export function formatShortDate(value: string | number | Date | null | undefined): string {
  if (!value) return "-";
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return SHORT_DATE_FORMATTER.format(date);
}

export function formatCurrency(amount: number | null | undefined): string {
  const safe = typeof amount === "number" && Number.isFinite(amount) ? amount : 0;
  return IDR_CURRENCY_FORMATTER.format(safe);
}

/**
 * Masks sensitive 16-digit NIK for table display per UU No. 27 Tahun 2022 (UU PDP).
 * Time Complexity: O(1)
 */
export function maskNik(nik: string | null | undefined): string {
  if (!nik) return "-";
  const clean = nik.trim();
  if (clean.length <= 8) return `${clean.slice(0, 2)}****`;
  return `${clean.slice(0, 4)}${"*".repeat(Math.max(4, clean.length - 8))}${clean.slice(-4)}`;
}

/**
 * Masks bank account numbers for general list views per UU PDP data minimization.
 * Time Complexity: O(1)
 */
export function maskAccountNumber(accountNumber: string | null | undefined): string {
  if (!accountNumber) return "-";
  const clean = accountNumber.trim();
  if (clean.length <= 6) return `${clean.slice(0, 2)}***`;
  return `${clean.slice(0, 3)}${"*".repeat(Math.max(3, clean.length - 6))}${clean.slice(-3)}`;
}

/**
 * Validates uploaded filename against path traversal and enforces strict extension whitelist.
 * Time Complexity: O(K) where K = allowedExtensions.length (<= 5, effectively O(1))
 */
export function isSafeDocumentExtension(fileName: string, allowedExtensions: string[]): boolean {
  const trimmed = fileName.trim();
  if (
    !trimmed ||
    trimmed.includes("..") ||
    trimmed.includes("/") ||
    trimmed.includes("\\") ||
    trimmed.includes("\0")
  ) {
    return false;
  }
  const lower = trimmed.toLowerCase();
  return allowedExtensions.some((ext) => lower.endsWith(ext.toLowerCase()));
}

/**
 * Checks whether a document/proof reference points to an object key in Neon Object Storage.
 * Time Complexity: O(1)
 */
export function isStoredObjectKey(ref: string | null | undefined): boolean {
  if (!ref) return false;
  return (ref.startsWith("siko/") || ref.startsWith("uploads/")) && !ref.includes("..");
}
