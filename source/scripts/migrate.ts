/**
 * Applies db/schema.sql against DATABASE_URL. Idempotent (all DDL uses
 * IF NOT EXISTS). Run with: `bun run db:migrate`.
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { Client } from "pg";

async function main(): Promise<void> {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    console.error("DATABASE_URL is not set; nothing to migrate.");
    process.exit(1);
  }

  const here = dirname(fileURLToPath(import.meta.url));
  const schemaPath = join(here, "..", "db", "schema.sql");
  const sql = readFileSync(schemaPath, "utf8");

  const client = new Client({
    connectionString,
    ssl: connectionString.includes("localhost") ? false : { rejectUnauthorized: false },
  });
  await client.connect();
  try {
    await client.query(sql);
    console.log("Migration applied successfully.");
  } finally {
    await client.end();
  }
}

main().catch((err) => {
  console.error("Migration failed:", err instanceof Error ? err.message : err);
  process.exit(1);
});
