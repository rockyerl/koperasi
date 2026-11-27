import { createRemoteJWKSet, jwtVerify, type JWTPayload } from "jose";

export function isNeonAuthConfigured(): boolean {
  return Boolean(
    process.env.NEON_AUTH_BASE_URL && process.env.NEON_AUTH_BASE_URL.trim().length > 0
  );
}

export interface VerifiedNeonJwtIdentity {
  sub: string;
  email: string;
  name: string;
  raw: JWTPayload;
}

let cachedJwksUrl: string | null = null;
let cachedJwksResolver: ReturnType<typeof createRemoteJWKSet> | null = null;

function getNeonJwksResolver(): ReturnType<typeof createRemoteJWKSet> | null {
  const jwksUrl =
    process.env.NEON_AUTH_JWKS_URL?.trim() ||
    (process.env.NEON_AUTH_BASE_URL
      ? `${process.env.NEON_AUTH_BASE_URL.replace(/\/$/, "")}/.well-known/jwks.json`
      : "");

  if (!jwksUrl) return null;

  if (jwksUrl !== cachedJwksUrl || !cachedJwksResolver) {
    cachedJwksUrl = jwksUrl;
    cachedJwksResolver = createRemoteJWKSet(new URL(jwksUrl));
  }
  return cachedJwksResolver;
}

/**
 * Cryptographically verifies an EdDSA (Ed25519) JWT issued by Neon Auth against NEON_AUTH_JWKS_URL.
 * Uses module-cached JWKSet so subsequent verifications run in O(1) without network roundtrips.
 */
export async function verifyNeonAuthJwt(token: string): Promise<VerifiedNeonJwtIdentity | null> {
  const jwks = getNeonJwksResolver();
  if (!jwks) return null;

  try {
    const { payload } = await jwtVerify(token, jwks, {
      algorithms: ["EdDSA"],
    });

    const email = typeof payload.email === "string" ? payload.email.trim().toLowerCase() : "";
    if (!payload.sub || !email) return null;

    const name =
      typeof payload.name === "string" && payload.name.trim().length > 0
        ? payload.name.trim()
        : (email.split("@")[0] ?? "Pengguna");

    return {
      sub: payload.sub,
      email,
      name,
      raw: payload,
    };
  } catch {
    return null;
  }
}
