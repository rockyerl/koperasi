import { createNeonAuth } from "@neon/auth/next/server";
import { cleanEnv } from "@/lib/env";
import { resolveAuthSecret } from "./secret";

export function isNeonAuthConfigured(): boolean {
  const baseUrl = cleanEnv(process.env.NEON_AUTH_BASE_URL);
  return baseUrl.startsWith("https://") || baseUrl.startsWith("http://");
}

const globalForNeonAuth = globalThis as unknown as {
  neonAuthInstance: ReturnType<typeof createNeonAuth> | undefined;
};

export function getNeonAuthServer() {
  const baseUrl = cleanEnv(process.env.NEON_AUTH_BASE_URL);
  if (!baseUrl || (!baseUrl.startsWith("https://") && !baseUrl.startsWith("http://"))) {
    return null;
  }

  if (!globalForNeonAuth.neonAuthInstance) {
    const cookieSecret = cleanEnv(process.env.NEON_AUTH_COOKIE_SECRET) || resolveAuthSecret();

    globalForNeonAuth.neonAuthInstance = createNeonAuth({
      baseUrl,
      cookies: {
        secret: cookieSecret,
      },
    });
  }

  return globalForNeonAuth.neonAuthInstance;
}
