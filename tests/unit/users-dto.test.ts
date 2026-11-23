import { describe, it, expect } from "vitest";
import { createUserSchema, updateUserSchema } from "@/features/users/dto";

describe("Users DTO Validation", () => {
  describe("createUserSchema", () => {
    it("should accept valid user payload", () => {
      const input = {
        name: "  Budi Santoso  ",
        email: "  Budi.Santoso@Kemhan.go.id  ",
        password: "SecurePassword1!",
        roleId: "role-staff-01",
        isActive: true,
      };
      const result = createUserSchema.safeParse(input);
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.name).toBe("Budi Santoso");
        expect(result.data.email).toBe("budi.santoso@kemhan.go.id");
      }
    });

    it("should reject passwords shorter than 8 characters", () => {
      const input = {
        name: "Budi Santoso",
        email: "budi@kemhan.go.id",
        password: "Pass1",
        roleId: "role-01",
      };
      const result = createUserSchema.safeParse(input);
      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error.issues.some((i) => i.message.includes("minimal 8 karakter"))).toBe(
          true
        );
      }
    });

    it("should reject passwords lacking uppercase letters", () => {
      const input = {
        name: "Budi Santoso",
        email: "budi@kemhan.go.id",
        password: "password123",
        roleId: "role-01",
      };
      const result = createUserSchema.safeParse(input);
      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error.issues.some((i) => i.message.includes("minimal 1 huruf besar"))).toBe(
          true
        );
      }
    });

    it("should reject passwords lacking numeric characters", () => {
      const input = {
        name: "Budi Santoso",
        email: "budi@kemhan.go.id",
        password: "PasswordWithoutNumber!",
        roleId: "role-01",
      };
      const result = createUserSchema.safeParse(input);
      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error.issues.some((i) => i.message.includes("minimal 1 angka"))).toBe(true);
      }
    });
  });

  describe("updateUserSchema", () => {
    it("should allow empty password when password is not being changed", () => {
      const input = {
        id: "user-123",
        name: "Updated Name",
        email: "updated@kemhan.go.id",
        password: "",
        roleId: "role-01",
        isActive: false,
      };
      const result = updateUserSchema.safeParse(input);
      expect(result.success).toBe(true);
    });

    it("should validate password complexity if a new password is provided", () => {
      const input = {
        id: "user-123",
        name: "Updated Name",
        email: "updated@kemhan.go.id",
        password: "weak",
        roleId: "role-01",
      };
      const result = updateUserSchema.safeParse(input);
      expect(result.success).toBe(false);
    });
  });
});
