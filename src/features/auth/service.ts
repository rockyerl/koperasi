import { randomUUID } from "crypto";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { members, permissions, rolePermissions, roles, users } from "@/db/schema";
import { hashPassword, verifyPassword } from "@/lib/auth/password";
import { getNeonAuthServer } from "@/lib/auth/neon-server";
import { setSessionCookie, clearSessionCookie, type SessionPayload } from "@/lib/auth/session";
import { logAudit } from "@/lib/audit";
import type { LoginInput } from "./dto";

export interface LoginResult {
  success: boolean;
  error?: string;
  user?: SessionPayload;
}

async function buildSessionForUser(userId: string): Promise<SessionPayload | null> {
  const user = await db.query.users.findFirst({
    where: eq(users.id, userId),
    with: { role: true },
  });
  if (!user || !user.isActive) return null;

  const [rolePerms, [linkedMember]] = await Promise.all([
    db
      .select({ code: permissions.code })
      .from(rolePermissions)
      .innerJoin(permissions, eq(rolePermissions.permissionId, permissions.id))
      .where(eq(rolePermissions.roleId, user.roleId)),
    db
      .select({ id: members.id, nip: members.nip, status: members.status })
      .from(members)
      .where(eq(members.email, user.email.toLowerCase()))
      .limit(1),
  ]);

  const activeMember = linkedMember && linkedMember.status === "AKTIF" ? linkedMember : undefined;

  return {
    userId: user.id,
    name: user.name,
    email: user.email,
    roleId: user.role.id,
    roleCode: user.role.code,
    roleName: user.role.name,
    permissions: rolePerms.map((rp) => rp.code),
    memberId: activeMember?.id,
    memberNip: activeMember?.nip,
  };
}

/**
 * Maps a Neon-Auth-verified email address to an authorized SIKO RBAC user.
 * Closed-loop KSP guard (UU P2SK): only existing `users` or `AKTIF` cooperative `members` can enter.
 */
export async function bridgeVerifiedEmailToSikoSession(params: {
  email: string;
  fallbackName: string;
  authSource: string;
  ipAddress?: string;
}): Promise<LoginResult> {
  const normalizedEmail = params.email.trim().toLowerCase();

  let existingUser = await db.query.users.findFirst({
    where: eq(users.email, normalizedEmail),
  });

  // Closed-loop auto-provisioning: if email belongs to an AKTIF KSP member, link as operational user
  if (!existingUser) {
    const [activeMember] = await db
      .select()
      .from(members)
      .where(eq(members.email, normalizedEmail))
      .limit(1);

    if (!activeMember || activeMember.status !== "AKTIF") {
      return {
        success: false,
        error:
          "Akses ditolak (Closed-Loop KSP): Email ini belum terdaftar sebagai pengurus atau anggota aktif koperasi.",
      };
    }

    const [memberRole] = await db.select().from(roles).where(eq(roles.code, "MEMBER")).limit(1);
    const [fallbackStaffRole] = memberRole
      ? [memberRole]
      : await db.select().from(roles).where(eq(roles.code, "STAFF")).limit(1);

    if (!fallbackStaffRole) {
      return { success: false, error: "Konfigurasi role dasar koperasi belum tersedia." };
    }

    const now = new Date();
    const newUserId = `user-neon-${randomUUID().slice(0, 8)}`;
    const randomHash = await hashPassword(randomUUID());

    await db.transaction(async (tx) => {
      await tx.insert(users).values({
        id: newUserId,
        name: activeMember.name || params.fallbackName,
        email: normalizedEmail,
        passwordHash: randomHash,
        roleId: fallbackStaffRole.id,
        isActive: true,
        createdAt: now,
        updatedAt: now,
      });

      await tx
        .update(members)
        .set({ invitationStatus: "TERDAFTAR", updatedAt: now })
        .where(eq(members.id, activeMember.id));
    });

    existingUser = await db.query.users.findFirst({
      where: eq(users.id, newUserId),
    });
  }

  if (!existingUser) {
    return { success: false, error: "Gagal memuat profil akses pengguna." };
  }

  if (!existingUser.isActive) {
    return { success: false, error: "Akun Anda telah dinonaktifkan. Hubungi administrator." };
  }

  const sessionPayload = await buildSessionForUser(existingUser.id);
  if (!sessionPayload) {
    return { success: false, error: "Gagal membangun sesi hak akses RBAC." };
  }

  await setSessionCookie(sessionPayload);

  await logAudit({
    actorId: sessionPayload.userId,
    actorEmail: sessionPayload.email,
    action: "AUTH_LOGIN",
    resource: "auth",
    details: { roleCode: sessionPayload.roleCode, authSource: params.authSource },
    ipAddress: params.ipAddress,
  });

  return { success: true, user: sessionPayload };
}

export async function login(
  input: { email?: string; identifier?: string; password: string },
  ipAddress?: string
): Promise<LoginResult> {
  const rawIdentifier = (input.identifier ?? input.email ?? "").trim();
  let normalizedEmail = rawIdentifier.toLowerCase();

  // Support login via Nomor Keanggotaan (NIP / ID Koperasi) as designed in Mobile PWA
  if (!rawIdentifier.includes("@")) {
    const [memberByNip] = await db
      .select()
      .from(members)
      .where(eq(members.nip, rawIdentifier))
      .limit(1);

    if (!memberByNip) {
      return { success: false, error: "ID keanggotaan tidak sesuai atau belum terdaftar." };
    }
    if (memberByNip.status !== "AKTIF") {
      return {
        success: false,
        error: `Status keanggotaan Anda (${memberByNip.status}) belum dapat mengakses aplikasi.`,
      };
    }
    normalizedEmail = memberByNip.email.trim().toLowerCase();
  }

  const neonAuth = getNeonAuthServer();

  // 1. Try Managed Neon Auth first when configured
  if (neonAuth) {
    try {
      const { data, error } = await neonAuth.signIn.email({
        email: normalizedEmail,
        password: input.password,
      });

      if (!error && data?.user?.email) {
        return bridgeVerifiedEmailToSikoSession({
          email: data.user.email,
          fallbackName: data.user.name || normalizedEmail,
          authSource: "NEON_AUTH_EMAIL",
          ipAddress,
        });
      }
    } catch {
      // Fall through to Turso RBAC user verification & seamless Neon Auth bootstrap
    }
  }

  // 2. Verify against Turso RBAC users table (supports seeded admins & local fallback)
  const user = await db.query.users.findFirst({
    where: eq(users.email, normalizedEmail),
    with: { role: true },
  });

  if (!user) {
    // Check if an AKTIF member exists but has not activated password yet
    const [unactivatedMember] = await db
      .select({ id: members.id, status: members.status })
      .from(members)
      .where(eq(members.email, normalizedEmail))
      .limit(1);

    if (unactivatedMember && unactivatedMember.status === "AKTIF") {
      return {
        success: false,
        error:
          "Akun anggota belum diaktivasi. Gunakan menu Aktivasi Undangan untuk membuat kata sandi.",
      };
    }

    return { success: false, error: "ID keanggotaan/email atau kata sandi tidak sesuai" };
  }

  if (!user.isActive) {
    return { success: false, error: "Akun Anda telah dinonaktifkan. Hubungi administrator." };
  }

  const isPasswordValid = await verifyPassword(input.password, user.passwordHash);
  if (!isPasswordValid) {
    return { success: false, error: "Kata sandi tidak sesuai" };
  }

  // Seamlessly sync verified SIKO user into Managed Neon Auth on first login if not yet present
  if (neonAuth) {
    try {
      await neonAuth.signUp.email({
        email: user.email,
        password: input.password,
        name: user.name,
      });
    } catch {
      // Ignore if account already exists in Neon Auth with a different credential state
    }
  }

  return bridgeVerifiedEmailToSikoSession({
    email: user.email,
    fallbackName: user.name,
    authSource: neonAuth ? "SIKO_TURSO_SYNCED_NEON" : "SIKO_TURSO_LOCAL",
    ipAddress,
  });
}

export async function activateMemberWithNeonAuth(params: {
  email: string;
  password: string;
}): Promise<LoginResult> {
  const normalizedEmail = params.email.trim().toLowerCase();

  // Closed-loop pre-check: only invited AKTIF members in Turso can activate an account
  const [member] = await db
    .select()
    .from(members)
    .where(eq(members.email, normalizedEmail))
    .limit(1);

  if (!member || member.status !== "AKTIF") {
    return {
      success: false,
      error:
        "Email tidak ditemukan dalam daftar Anggota Aktif KSP. Hubungi Admin Koperasi untuk didaftarkan di Master Anggota.",
    };
  }

  const neonAuth = getNeonAuthServer();
  if (neonAuth) {
    const { error } = await neonAuth.signUp.email({
      email: normalizedEmail,
      password: params.password,
      name: member.name,
    });

    if (error) {
      return {
        success: false,
        error: error.message || "Gagal mendaftarkan identitas pada layanan Neon Auth.",
      };
    }
  } else {
    // Local / Turso direct password provisioning when Neon Auth env is absent
    const [memberRole] = await db.select().from(roles).where(eq(roles.code, "MEMBER")).limit(1);
    if (memberRole) {
      const now = new Date();
      const passwordHash = await hashPassword(params.password);
      const existing = await db.query.users.findFirst({
        where: eq(users.email, normalizedEmail),
      });
      if (existing) {
        await db
          .update(users)
          .set({ passwordHash, roleId: memberRole.id, isActive: true, updatedAt: now })
          .where(eq(users.id, existing.id));
      } else {
        await db.insert(users).values({
          id: `user-mem-${randomUUID().slice(0, 8)}`,
          name: member.name,
          email: normalizedEmail,
          passwordHash,
          roleId: memberRole.id,
          isActive: true,
          createdAt: now,
          updatedAt: now,
        });
      }
      await db
        .update(members)
        .set({ invitationStatus: "TERDAFTAR", updatedAt: now })
        .where(eq(members.id, member.id));
    }
  }

  return bridgeVerifiedEmailToSikoSession({
    email: normalizedEmail,
    fallbackName: member.name,
    authSource: "NEON_AUTH_MEMBER_ACTIVATION",
  });
}

export async function logout(userId?: string, email?: string): Promise<void> {
  const neonAuth = getNeonAuthServer();
  if (neonAuth) {
    try {
      await neonAuth.signOut();
    } catch {
      // Ignore upstream sign-out errors while clearing local session cookie
    }
  }

  if (userId) {
    await logAudit({
      actorId: userId,
      actorEmail: email,
      action: "AUTH_LOGOUT",
      resource: "auth",
    });
  }
  await clearSessionCookie();
}
