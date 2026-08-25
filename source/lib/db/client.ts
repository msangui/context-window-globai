/**
 * Postgres access. Uses `pg` (node-postgres) with a lazily-created pool so the
 * module is import-safe even when DATABASE_URL is unset (build, unit tests,
 * no-persistence dry runs). A standard connection string works for both the
 * local docker-compose Postgres and managed Neon Postgres.
 */
import { Pool, type QueryResultRow } from "pg";
import { config } from "@/lib/config";

let pool: Pool | null = null;

export function isDbConfigured(): boolean {
  return config.databaseUrl.trim() !== "";
}

function getPool(): Pool {
  if (!isDbConfigured()) {
    throw new Error(
      "DATABASE_URL is not configured; persistence is unavailable in this environment.",
    );
  }
  if (pool === null) {
    pool = new Pool({
      connectionString: config.databaseUrl,
      max: 5,
      // Neon requires TLS; the connection string carries `sslmode=require`.
      ssl: config.databaseUrl.includes("localhost") ? false : { rejectUnauthorized: false },
    });
  }
  return pool;
}

export async function query<T extends QueryResultRow>(
  text: string,
  params: readonly unknown[] = [],
): Promise<T[]> {
  const result = await getPool().query<T>(text, params as unknown[]);
  return result.rows;
}

/** Runs `fn` inside a single transaction, rolling back on error. */
export async function withTransaction<T>(
  fn: (run: <R extends QueryResultRow>(text: string, params?: readonly unknown[]) => Promise<R[]>) => Promise<T>,
): Promise<T> {
  const client = await getPool().connect();
  try {
    await client.query("BEGIN");
    const run = async <R extends QueryResultRow>(
      text: string,
      params: readonly unknown[] = [],
    ): Promise<R[]> => {
      const res = await client.query<R>(text, params as unknown[]);
      return res.rows;
    };
    const out = await fn(run);
    await client.query("COMMIT");
    return out;
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}
