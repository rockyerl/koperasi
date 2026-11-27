import { drizzle, type LibSQLDatabase } from "drizzle-orm/libsql";
import { createClient, type Client } from "@libsql/client";
import { cleanEnv, normalizeDatabaseUrl } from "@/lib/env";
import * as schema from "./schema";

// Global client & Drizzle instance cache to prevent duplicate connections during HMR / serverless reuse
const globalForDb = globalThis as unknown as {
  libsqlClient: Client | undefined;
  drizzleDb: LibSQLDatabase<typeof schema> | undefined;
  pragmasInitialized: boolean | undefined;
};

function getOrCreateClient(): Client {
  if (globalForDb.libsqlClient) {
    return globalForDb.libsqlClient;
  }

  const dbUrl = normalizeDatabaseUrl(process.env.DATABASE_URL);
  const dbAuthToken = cleanEnv(process.env.DATABASE_AUTH_TOKEN) || undefined;

  const instance = createClient({
    url: dbUrl,
    authToken: dbAuthToken,
  });

  globalForDb.libsqlClient = instance;

  // Apply SQLite engine performance & concurrency PRAGMAs once for local file databases only
  if (dbUrl.startsWith("file:") && !globalForDb.pragmasInitialized) {
    globalForDb.pragmasInitialized = true;
    void (async () => {
      try {
        await instance.execute("PRAGMA journal_mode = WAL;");
        await instance.execute("PRAGMA synchronous = NORMAL;");
        await instance.execute("PRAGMA foreign_keys = ON;");
        await instance.execute("PRAGMA busy_timeout = 5000;");
        await instance.execute("PRAGMA cache_size = -20000;");
        await instance.execute("PRAGMA temp_store = MEMORY;");
      } catch {
        // Safely ignore if driver/environment restricts local PRAGMAs
      }
    })();
  }

  return instance;
}

function getOrCreateDb(): LibSQLDatabase<typeof schema> {
  if (!globalForDb.drizzleDb) {
    globalForDb.drizzleDb = drizzle(getOrCreateClient(), { schema });
  }
  return globalForDb.drizzleDb;
}

/**
 * Lazy LibSQL client proxy so importing `@/db` during Next.js `Collecting page data`
 * build steps never triggers eager network/URL initialization before runtime requests.
 */
export const client: Client = new Proxy({} as Client, {
  get(_target, prop) {
    const instance = getOrCreateClient();
    const value = Reflect.get(instance, prop, instance);
    return typeof value === "function" ? value.bind(instance) : value;
  },
});

export const db: LibSQLDatabase<typeof schema> = new Proxy({} as LibSQLDatabase<typeof schema>, {
  get(_target, prop) {
    const instance = getOrCreateDb();
    const value = Reflect.get(instance, prop, instance);
    return typeof value === "function" ? value.bind(instance) : value;
  },
});
