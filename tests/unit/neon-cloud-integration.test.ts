import { describe, expect, it } from "vitest";
import { sanitizeStorageFileName } from "@/lib/storage";
import { isStoredObjectKey } from "@/lib/utils";

describe("Neon Object Storage & Neon Auth Cloud Security Guards", () => {
  it("sanitizes uploaded filenames and enforces siko/ or uploads/ object key prefixes without traversal", () => {
    expect(sanitizeStorageFileName("../../etc/passwd")).toBe("passwd");
    expect(sanitizeStorageFileName("Bukti Transfer #1 (BCA).pdf")).toBe(
      "Bukti_Transfer__1__BCA_.pdf"
    );

    expect(isStoredObjectKey("siko/loan-proofs/2026-11/a1b2c3d4-bukti.pdf")).toBe(true);
    expect(isStoredObjectKey("uploads/file.txt")).toBe(true);
    expect(isStoredObjectKey("siko/../secret.pdf")).toBe(false);
    expect(isStoredObjectKey("bukti_manual.pdf")).toBe(false);
    expect(isStoredObjectKey(null)).toBe(false);
  });
});
