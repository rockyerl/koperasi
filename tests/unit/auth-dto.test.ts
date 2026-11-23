import { describe, it, expect } from "vitest";
import { loginSchema } from "@/features/auth/dto";

describe("Auth DTO Validation (loginSchema)", () => {
  it("should validate and normalize valid credentials", () => {
    const input = {
      email: "  SuperAdmin@Sundawa.ID  ",
      password: "Password123!",
    };
    const result = loginSchema.safeParse(input);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.email).toBe("superadmin@sundawa.id");
      expect(result.data.password).toBe("Password123!");
    }
  });

  it("should reject invalid email format", () => {
    const input = {
      email: "not-an-email",
      password: "Password123!",
    };
    const result = loginSchema.safeParse(input);
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0].message).toContain("Format email tidak valid");
    }
  });

  it("should reject empty password", () => {
    const input = {
      email: "admin@sundawa.id",
      password: "",
    };
    const result = loginSchema.safeParse(input);
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0].message).toContain("Password wajib diisi");
    }
  });
});
