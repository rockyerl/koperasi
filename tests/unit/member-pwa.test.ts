import { describe, expect, it } from "vitest";
import fs from "fs";
import path from "path";
import { unifiedLoginSchema } from "@/features/auth/dto";
import {
  addMemberBankAccountSchema,
  memberWithdrawalRequestSchema,
  setupOrChangePinSchema,
  sixDigitPinSchema,
} from "@/features/member-portal/dto";
import { formatMonthGroupLabel } from "@/features/member-portal/service";
import { getDefaultHomeRoute } from "@/lib/auth/session";

describe("Member PWA: login, PIN 6 digit, DTO guards", () => {
  it("accepts NIP or email as unified login identifier", () => {
    expect(unifiedLoginSchema.safeParse({ identifier: "0020110704", password: "x" }).success).toBe(
      true
    );
    const mail = unifiedLoginSchema.safeParse({ identifier: " A@B.ID ", password: "x" });
    expect(mail.success && mail.data.identifier).toBe("a@b.id");
    expect(unifiedLoginSchema.safeParse({ identifier: "abc", password: "x" }).success).toBe(false);
  });

  it("enforces exactly 6 numeric digits for transaction PIN", () => {
    expect(sixDigitPinSchema.safeParse("123456").success).toBe(true);
    expect(sixDigitPinSchema.safeParse("12345").success).toBe(false);
    expect(sixDigitPinSchema.safeParse("12a456").success).toBe(false);
    expect(
      setupOrChangePinSchema.safeParse({
        currentCredential: "x",
        newPin: "123456",
        confirmPin: "654321",
      }).success
    ).toBe(false);
  });

  it("requires consent and PIN on withdrawal", () => {
    const base = { amount: 100000, bankAccountId: "b1", pin: "123456", consentAccepted: true };
    expect(memberWithdrawalRequestSchema.safeParse(base).success).toBe(true);
    expect(
      memberWithdrawalRequestSchema.safeParse({ ...base, consentAccepted: false }).success
    ).toBe(false);
    expect(memberWithdrawalRequestSchema.safeParse({ ...base, amount: 1000 }).success).toBe(false);
  });

  it("validates bank account numbers", () => {
    expect(
      addMemberBankAccountSchema.safeParse({
        bankName: "BCA",
        accountNumber: "5410056367",
        accountHolder: "Banyu",
      }).success
    ).toBe(true);
    expect(
      addMemberBankAccountSchema.safeParse({
        bankName: "BCA",
        accountNumber: "12ab",
        accountHolder: "Banyu",
      }).success
    ).toBe(false);
  });

  it("routes roles and groups months in Indonesian", () => {
    expect(getDefaultHomeRoute("MEMBER")).toBe("/anggota");
    expect(getDefaultHomeRoute("ADMIN")).toBe("/dashboard");
    expect(formatMonthGroupLabel("2026-11-05")).toBe("November 2026");
  });

  it("ships PWA manifest, service worker, and member isolation in middleware", () => {
    const root = path.resolve(__dirname, "../..");
    const manifest = fs.readFileSync(path.join(root, "src/app/manifest.ts"), "utf-8");
    expect(manifest).toContain('display: "standalone"');
    expect(fs.existsSync(path.join(root, "public/sw.js"))).toBe(true);
    const mw = fs.readFileSync(path.join(root, "src/middleware.ts"), "utf-8");
    expect(mw).toContain('pathname.startsWith("/anggota")');
    expect(mw).toContain('roleCode === "MEMBER"');
  });

  it("scopes every member action to session.memberId", () => {
    const root = path.resolve(__dirname, "../..");
    const actions = fs.readFileSync(
      path.join(root, "src/features/member-portal/actions.ts"),
      "utf-8"
    );
    expect(actions.match(/requireMemberSession\(\)/g)?.length).toBeGreaterThanOrEqual(10);
    expect(actions).not.toContain('formData.get("memberId")');
  });
});
