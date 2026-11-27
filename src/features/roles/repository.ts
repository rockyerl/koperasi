import { db } from "@/db";
import {
  roles,
  permissions,
  rolePermissions,
  users,
  type Role,
  type Permission,
} from "@/db/schema";
import { eq, sql, asc } from "drizzle-orm";
import { randomUUID } from "crypto";

export interface RoleWithDetails extends Role {
  userCount: number;
  permissions: Permission[];
}

export async function getAllRolesWithDetails(): Promise<RoleWithDetails[]> {
  // Single-roundtrip parallel batch instead of 2*R + 1 N+1 queries
  const [allRoles, userCounts, allRolePerms] = await Promise.all([
    db.select().from(roles).orderBy(asc(roles.createdAt)),
    db
      .select({
        roleId: users.roleId,
        count: sql<number>`count(*)`,
      })
      .from(users)
      .groupBy(users.roleId),
    db
      .select({
        roleId: rolePermissions.roleId,
        id: permissions.id,
        code: permissions.code,
        name: permissions.name,
        group: permissions.group,
        description: permissions.description,
      })
      .from(rolePermissions)
      .innerJoin(permissions, eq(rolePermissions.permissionId, permissions.id)),
  ]);

  const countByRoleId = new Map<string, number>();
  for (const row of userCounts) {
    countByRoleId.set(row.roleId, Number(row.count || 0));
  }

  const permsByRoleId = new Map<string, Permission[]>();
  for (const row of allRolePerms) {
    const list = permsByRoleId.get(row.roleId) ?? [];
    list.push({
      id: row.id,
      code: row.code,
      name: row.name,
      group: row.group,
      description: row.description,
    });
    permsByRoleId.set(row.roleId, list);
  }

  return allRoles.map((role) => ({
    ...role,
    userCount: countByRoleId.get(role.id) ?? 0,
    permissions: permsByRoleId.get(role.id) ?? [],
  }));
}

export async function getRoleById(id: string): Promise<RoleWithDetails | null> {
  const [role, userCountRows, rolePerms] = await Promise.all([
    db.query.roles.findFirst({
      where: eq(roles.id, id),
    }),
    db
      .select({ count: sql<number>`count(*)` })
      .from(users)
      .where(eq(users.roleId, id)),
    db
      .select({
        id: permissions.id,
        code: permissions.code,
        name: permissions.name,
        group: permissions.group,
        description: permissions.description,
      })
      .from(rolePermissions)
      .innerJoin(permissions, eq(rolePermissions.permissionId, permissions.id))
      .where(eq(rolePermissions.roleId, id)),
  ]);

  if (!role) return null;

  return {
    ...role,
    userCount: Number(userCountRows[0]?.count || 0),
    permissions: rolePerms,
  };
}

export async function getAllPermissions(): Promise<Permission[]> {
  return db.select().from(permissions).orderBy(asc(permissions.group), asc(permissions.name));
}

export async function createRoleWithPermissions(
  data: { name: string; code: string; description?: string },
  permissionIds: string[]
): Promise<Role> {
  const id = randomUUID();
  const now = new Date();

  await db.transaction(async (tx) => {
    await tx.insert(roles).values({
      id,
      name: data.name,
      code: data.code,
      description: data.description || "",
      isSystem: false,
      createdAt: now,
      updatedAt: now,
    });

    if (permissionIds.length > 0) {
      const permsToInsert = permissionIds.map((pId) => ({
        id: randomUUID(),
        roleId: id,
        permissionId: pId,
      }));
      await tx.insert(rolePermissions).values(permsToInsert);
    }
  });

  const created = await db.query.roles.findFirst({ where: eq(roles.id, id) });
  return created!;
}

export async function updateRoleWithPermissions(
  id: string,
  data: { name: string; description?: string },
  permissionIds: string[]
): Promise<Role> {
  const now = new Date();

  await db.transaction(async (tx) => {
    await tx
      .update(roles)
      .set({
        name: data.name,
        description: data.description,
        updatedAt: now,
      })
      .where(eq(roles.id, id));

    await tx.delete(rolePermissions).where(eq(rolePermissions.roleId, id));

    if (permissionIds.length > 0) {
      const permsToInsert = permissionIds.map((pId) => ({
        id: randomUUID(),
        roleId: id,
        permissionId: pId,
      }));
      await tx.insert(rolePermissions).values(permsToInsert);
    }
  });

  const updated = await db.query.roles.findFirst({ where: eq(roles.id, id) });
  return updated!;
}

export async function deleteRoleById(id: string): Promise<void> {
  await db.transaction(async (tx) => {
    await tx.delete(rolePermissions).where(eq(rolePermissions.roleId, id));
    await tx.delete(roles).where(eq(roles.id, id));
  });
}
