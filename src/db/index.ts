import { drizzle } from "drizzle-orm/libsql";
import { createClient } from "@libsql/client";
import * as schema from "./schema";

const dbUrl = process.env.DATABASE_URL || "file:local.db";
const dbAuthToken = process.env.DATABASE_AUTH_TOKEN || undefined;

// Global client & pragma initialization cache to prevent duplicate connections during HMR
const globalForDb = globalThis as unknown as {
  libsqlClient: ReturnType<typeof createClient> | undefined;
  pragmasInitialized: boolean | undefined;
};

export const client =
  globalForDb.libsqlClient ??
  createClient({
    url: dbUrl,
    authToken: dbAuthToken,
  });

if (process.env.NODE_ENV !== "production") {
  globalForDb.libsqlClient = client;
}

// Apply SQLite engine performance & concurrency PRAGMAs once for local file databases only
if (dbUrl.startsWith("file:") && !globalForDb.pragmasInitialized) {
  globalForDb.pragmasInitialized = true;
  void (async () => {
    try {
      await client.execute("PRAGMA journal_mode = WAL;");
      await client.execute("PRAGMA synchronous = NORMAL;");
      await client.execute("PRAGMA foreign_keys = ON;");
      await client.execute("PRAGMA busy_timeout = 5000;");
      await client.execute("PRAGMA cache_size = -20000;");
      await client.execute("PRAGMA temp_store = MEMORY;");
    } catch {
      // Safely ignore if driver/environment restricts local PRAGMAs
    }
  })();
}

export const db = drizzle(client, { schema });
