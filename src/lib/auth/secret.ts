import { cleanEnv } from "@/lib/env";

const DEV_FALLBACK_SECRET = "sundawa-dev-secret-super-secure-key-32-chars-long!";

/**
 * Edge- and Node-compatible fail-closed secret resolver (OWASP ASVS V6 / V14).
 * Rejects missing, short (<32 chars), or placeholder secrets in production runtime
 * while preserving deterministic local dev/test execution and build-phase compilation.
 */
export function resolveAuthSecret(env: Record<string, string | undefined> = process.env): string {
  const configured = cleanEnv(env.AUTH_SECRET);
  const isProdRuntime =
    env.NODE_ENV === "production" && env.NEXT_PHASE !== "phase-production-build";

  if (isProdRuntime) {
    if (
      !configured ||
      configured.length < 32 ||
      configured === DEV_FALLBACK_SECRET ||
      configured.includes("change-this")
    ) {
      throw new Error(
        "Konfigurasi AUTH_SECRET wajib diisi minimal 32 karakter acak untuk lingkungan production."
      );
    }
    return configured;
  }

  return configured && configured.length >= 32 ? configured : DEV_FALLBACK_SECRET;
}
