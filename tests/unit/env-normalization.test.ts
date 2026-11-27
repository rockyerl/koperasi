import { describe, expect, it } from "vitest";
import { cleanEnv, normalizeDatabaseUrl } from "@/lib/env";

describe("Cloud Environment Sanitization & LibSQL URL Normalization", () => {
  it("strips accidental surrounding quotes and whitespace from Vercel env values", () => {
    expect(cleanEnv('  "libsql://ksp-demo.turso.io" \n')).toBe("libsql://ksp-demo.turso.io");
    expect(cleanEnv(" 'https://example.neon.tech' ")).toBe("https://example.neon.tech");
    expect(cleanEnv(undefined)).toBe("");
  });

  it("normalizes valid Turso URLs, quoted URLs, and bare .turso.io hostnames", () => {
    expect(normalizeDatabaseUrl('"libsql://ksp-rockyerlianto.aws-ap-northeast-1.turso.io"')).toBe(
      "libsql://ksp-rockyerlianto.aws-ap-northeast-1.turso.io"
    );
    expect(normalizeDatabaseUrl("ksp-rockyerlianto.aws-ap-northeast-1.turso.io")).toBe(
      "libsql://ksp-rockyerlianto.aws-ap-northeast-1.turso.io"
    );
    expect(normalizeDatabaseUrl("file:local.db")).toBe("file:local.db");
  });

  it("throws a clear actionable message if JWT token is accidentally pasted into DATABASE_URL", () => {
    expect(() => normalizeDatabaseUrl("eyJhbGciOiJFZERTQSIsInR5cCI6IkpXVCJ9.abc.def")).toThrow(
      /DATABASE_URL tidak valid/
    );
  });
});
