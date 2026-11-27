import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { requestCache } from "@/lib/cache";
import { resolveAuthSecret } from "./secret";

export { resolveAuthSecret };

const SESSION_COOKIE_NAME = "sundawa_session";
const SESSION_DURATION_SECONDS = 60 * 60 * 24; // 24 hours

export interface SessionPayload {
  userId: string;
  name: string;
  email: string;
  roleId: string;
  roleCode: string;
  roleName: string;
  permissions: string[];
  memberId?: string;
  memberNip?: string;
}

export function getDefaultHomeRoute(roleCode?: string): string {
  return roleCode === "MEMBER" ? "/anggota" : "/dashboard";
}

let cachedSecretSource: string | null = null;
let cachedSecretBytes: Uint8Array | null = null;

function getAuthSecretKey(): Uint8Array {
  const secret = resolveAuthSecret();
  if (secret !== cachedSecretSource || !cachedSecretBytes) {
    cachedSecretSource = secret;
    cachedSecretBytes = new TextEncoder().encode(secret);
  }
  return cachedSecretBytes;
}

/**
 * Sign session JWT with jose
 */
export async function signSession(payload: SessionPayload): Promise<string> {
  const secretKey = getAuthSecretKey();
  return new SignJWT({ ...payload })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${SESSION_DURATION_SECONDS}s`)
    .sign(secretKey);
}

/**
 * Verify session JWT with jose
 */
export async function verifySession(token: string): Promise<SessionPayload | null> {
  try {
    const secretKey = getAuthSecretKey();
    const { payload } = await jwtVerify(token, secretKey, {
      algorithms: ["HS256"],
    });
    return payload as unknown as SessionPayload;
  } catch {
    return null;
  }
}

/**
 * Set session cookie in Next.js Server Action / Route Handler
 */
export async function setSessionCookie(payload: SessionPayload): Promise<void> {
  const token = await signSession(payload);
  const cookieStore = await cookies();

  cookieStore.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_DURATION_SECONDS,
  });
}

/**
 * Clear session cookie
 */
export async function clearSessionCookie(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.delete(SESSION_COOKIE_NAME);
}

/**
 * Read current session from cookies (deduplicated per HTTP request via React.cache)
 */
export const getSession = requestCache(async (): Promise<SessionPayload | null> => {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!token) return null;
  return verifySession(token);
});
