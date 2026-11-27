import { NextResponse } from "next/server";
import { client } from "@/db";
import { isNeonAuthConfigured } from "@/lib/auth/jwks";
import { isObjectStorageConfigured } from "@/lib/storage";

export const dynamic = "force-dynamic";

export async function GET() {
  const startedAt = performance.now();
  try {
    await client.execute("SELECT 1 AS ok");
    const latencyMs = Number((performance.now() - startedAt).toFixed(2));

    return NextResponse.json(
      {
        status: "ok",
        service: "siko-ksp-sundawa",
        database: "connected",
        neonAuthConfigured: isNeonAuthConfigured(),
        objectStorageConfigured: isObjectStorageConfigured(),
        latencyMs,
        timestamp: new Date().toISOString(),
      },
      {
        status: 200,
        headers: {
          "Cache-Control": "no-store, max-age=0",
        },
      }
    );
  } catch {
    return NextResponse.json(
      {
        status: "degraded",
        service: "siko-ksp-sundawa",
        database: "unreachable",
        neonAuthConfigured: isNeonAuthConfigured(),
        objectStorageConfigured: isObjectStorageConfigured(),
        timestamp: new Date().toISOString(),
      },
      {
        status: 503,
        headers: {
          "Cache-Control": "no-store, max-age=0",
        },
      }
    );
  }
}
