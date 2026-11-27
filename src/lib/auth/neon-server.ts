import { createNeonAuth } from "@neon/auth/next/server";
import { resolveAuthSecret } from "./secret";

export function isNeonAuthConfigured(): boolean {
  return Boolean(
    process.env.NEON_AUTH_BASE_URL && process.env.NEON_AUTH_BASE_URL.trim().length > 0
  );
}

const globalForNeonAuth = globalThis as unknown as {
  neonAuthInstance: ReturnType<typeof createNeonAuth> | undefined;
};

export function getNeonAuthServer() {
  const baseUrl = process.env.NEON_AUTH_BASE_URL?.trim();
  if (!baseUrl) return null;

  if (!globalForNeonAuth.neonAuthInstance) {
    const cookieSecret = process.env.NEON_AUTH_COOKIE_SECRET?.trim() || resolveAuthSecret();

    globalForNeonAuth.neonAuthInstance = createNeonAuth({
      baseUrl,
      cookies: {
        secret: cookieSecret,
      },
    });
  }

  return globalForNeonAuth.neonAuthInstance;
}
