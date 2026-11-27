import { describe, expect, it } from "vitest";
import { resolveAuthSecret } from "@/lib/auth/session";
import { GET as getHealth } from "@/app/api/health/route";

describe("Production Readiness Guards & Health Endpoint", () => {
  it("fails closed in production runtime when AUTH_SECRET is missing, weak, or placeholder", () => {
    expect(() =>
      resolveAuthSecret({
        NODE_ENV: "production",
      })
    ).toThrow(/AUTH_SECRET/);

    expect(() =>
      resolveAuthSecret({
        NODE_ENV: "production",
        AUTH_SECRET: "too-short-secret",
      })
    ).toThrow(/AUTH_SECRET/);

    expect(() =>
      resolveAuthSecret({
        NODE_ENV: "production",
        AUTH_SECRET: "change-this-to-a-very-secure-random-secret-key-in-production-32chars",
      })
    ).toThrow(/AUTH_SECRET/);

    expect(() =>
      resolveAuthSecret({
        NODE_ENV: "production",
        AUTH_SECRET: "sundawa-dev-secret-super-secure-key-32-chars-long!",
      })
    ).toThrow(/AUTH_SECRET/);
  });

  it("accepts cryptographically strong 32+ char AUTH_SECRET in production runtime", () => {
    const strongSecret = "k9X2vM8qP4rT7wZ1nB5cF0hJ3lQ6sV9yA2dG5kM8pR1u";
    expect(
      resolveAuthSecret({
        NODE_ENV: "production",
        AUTH_SECRET: strongSecret,
      })
    ).toBe(strongSecret);
  });

  it("allows Next.js static build phase without throwing before runtime secrets are injected", () => {
    const secret = resolveAuthSecret({
      NODE_ENV: "production",
      NEXT_PHASE: "phase-production-build",
    });
    expect(secret.length).toBeGreaterThanOrEqual(32);
  });

  it("exposes /api/health readiness probe with no-store cache headers", async () => {
    const response = await getHealth();
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toContain("no-store");

    const body = (await response.json()) as {
      status: string;
      service: string;
      database: string;
      latencyMs: number;
    };
    expect(body.status).toBe("ok");
    expect(body.service).toBe("siko-ksp-sundawa");
    expect(body.database).toBe("connected");
    expect(typeof body.latencyMs).toBe("number");
  });
});
