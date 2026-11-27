/**
 * Sanitizes environment variable values copied into cloud dashboards (e.g. Vercel)
 * by trimming whitespace/newlines and stripping accidental surrounding quotes ("..." or '...').
 */
export function cleanEnv(raw: string | undefined | null): string {
  if (!raw) return "";
  let val = raw.trim();
  if (
    (val.startsWith('"') && val.endsWith('"') && val.length >= 2) ||
    (val.startsWith("'") && val.endsWith("'") && val.length >= 2)
  ) {
    val = val.slice(1, -1).trim();
  }
  return val;
}

/**
 * Normalizes and validates LibSQL / Turso / SQLite connection URLs.
 * Auto-repairs bare `*.turso.io` hostnames missing the `libsql://` scheme.
 */
export function normalizeDatabaseUrl(rawUrl: string | undefined | null): string {
  const cleaned = cleanEnv(rawUrl);
  if (!cleaned) {
    return process.env.VERCEL ? ":memory:" : "file:local.db";
  }

  if (cleaned === ":memory:" || cleaned.startsWith("file:")) {
    return cleaned;
  }

  let candidate = cleaned;
  if (!/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(candidate) && candidate.includes(".turso.io")) {
    candidate = `libsql://${candidate}`;
  }

  try {
    const parsed = new URL(candidate);
    const allowedProtocols = new Set(["libsql:", "https:", "http:", "ws:", "wss:", "file:"]);
    if (!allowedProtocols.has(parsed.protocol)) {
      throw new Error(`Unsupported protocol ${parsed.protocol}`);
    }
    return candidate;
  } catch {
    throw new Error(
      "Konfigurasi DATABASE_URL tidak valid. Pastikan menggunakan format libsql://<nama-db>.turso.io tanpa tanda kutip, dan letakkan token JWT pada DATABASE_AUTH_TOKEN."
    );
  }
}
