import { describe, it, expect } from "vitest";
import { hasPermission } from "@/lib/auth/context";
import type { SessionPayload } from "@/lib/auth/session";

describe("Dynamic Navigation Permission Filtering", () => {
  const superAdminSession: SessionPayload = {
    userId: "u-super",
    email: "super@sundawa.id",
    name: "Super Admin",
    roleId: "r-super",
    roleCode: "SUPER_ADMIN",
    roleName: "Super Admin",
    permissions: ["dashboard.view", "users.manage", "roles.manage"],
  };

  const adminSession: SessionPayload = {
    userId: "u-admin",
    email: "admin@sundawa.id",
    name: "Admin",
    roleId: "r-admin",
    roleCode: "ADMIN",
    roleName: "Administrator",
    permissions: ["dashboard.view", "users.read", "roles.read"],
  };

  const staffSession: SessionPayload = {
    userId: "u-staff",
    email: "staff@sundawa.id",
    name: "Staff",
    roleId: "r-staff",
    roleCode: "STAFF",
    roleName: "Staff Operasional",
    permissions: ["dashboard.view", "reports.view"],
  };

  it("should permit superadmin to access any permission via wildcard or direct code", () => {
    expect(hasPermission(superAdminSession, "users.create")).toBe(true);
    expect(hasPermission(superAdminSession, "roles.delete")).toBe(true);
    expect(hasPermission(superAdminSession, "gis.manage")).toBe(true);
  });

  it("should permit admin only for granted permissions", () => {
    expect(hasPermission(adminSession, "dashboard.view")).toBe(true);
    expect(hasPermission(adminSession, "users.read")).toBe(true);
    expect(hasPermission(adminSession, "users.create")).toBe(false);
    expect(hasPermission(adminSession, "roles.delete")).toBe(false);
  });

  it("should restrict staff from user and role management pages", () => {
    expect(hasPermission(staffSession, "dashboard.view")).toBe(true);
    expect(hasPermission(staffSession, "reports.view")).toBe(true);
    expect(hasPermission(staffSession, "users.read")).toBe(false);
    expect(hasPermission(staffSession, "roles.read")).toBe(false);
  });

  it("should reject null or unauthenticated sessions", () => {
    expect(hasPermission(null, "dashboard.view")).toBe(false);
    expect(hasPermission(undefined, "dashboard.view")).toBe(false);
  });
});
