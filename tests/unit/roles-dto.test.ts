import { describe, it, expect } from "vitest";
import { createRoleSchema, updateRoleSchema } from "@/features/roles/dto";

describe("Roles DTO Validation", () => {
  describe("createRoleSchema", () => {
    it("should validate and format valid role payload", () => {
      const input = {
        name: "  Auditor Keamanan  ",
        code: "AUDITOR_KEMHAN",
        description: "Petugas audit dan evaluasi kepatuhan",
        permissionIds: ["perm-01", "perm-02"],
      };
      const result = createRoleSchema.safeParse(input);
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.name).toBe("Auditor Keamanan");
        expect(result.data.code).toBe("AUDITOR_KEMHAN");
        expect(result.data.permissionIds).toEqual(["perm-01", "perm-02"]);
      }
    });

    it("should reject role code with lowercase letters or special characters", () => {
      const invalidCodes = ["auditor_kemhan", "AUDITOR-KEMHAN", "AUDITOR KEMHAN", "AUD@123"];
      for (const code of invalidCodes) {
        const result = createRoleSchema.safeParse({
          name: "Role Name",
          code,
        });
        expect(result.success).toBe(false);
      }
    });

    it("should reject role name shorter than 3 characters", () => {
      const result = createRoleSchema.safeParse({
        name: "AB",
        code: "VALID_CODE",
      });
      expect(result.success).toBe(false);
    });
  });

  describe("updateRoleSchema", () => {
    it("should validate update role input", () => {
      const input = {
        id: "role-xyz",
        name: "Updated Role Name",
        description: "New description",
        permissionIds: ["perm-10"],
      };
      const result = updateRoleSchema.safeParse(input);
      expect(result.success).toBe(true);
    });

    it("should reject missing ID", () => {
      const input = {
        id: "",
        name: "Updated Role Name",
      };
      const result = updateRoleSchema.safeParse(input);
      expect(result.success).toBe(false);
    });
  });
});
