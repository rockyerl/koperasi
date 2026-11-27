import { defineConfig } from "drizzle-kit";
import * as dotenv from "dotenv";
import { cleanEnv, normalizeDatabaseUrl } from "./src/lib/env";

dotenv.config();

const dbUrl = normalizeDatabaseUrl(process.env.DATABASE_URL);
const dbAuthToken = cleanEnv(process.env.DATABASE_AUTH_TOKEN) || undefined;
const isTurso = dbUrl.startsWith("libsql://") || dbUrl.startsWith("https://");

export default defineConfig(
  isTurso
    ? {
        schema: "./src/db/schema.ts",
        out: "./drizzle",
        dialect: "turso",
        dbCredentials: {
          url: dbUrl,
          authToken: dbAuthToken,
        },
      }
    : {
        schema: "./src/db/schema.ts",
        out: "./drizzle",
        dialect: "sqlite",
        dbCredentials: {
          url: dbUrl,
        },
      }
);
