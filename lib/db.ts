import "server-only";

import { Pool } from "pg";

const globalForDatabase = globalThis as unknown as {
  bookshelfPool: Pool | undefined;
};

export function getPool(): Pool {
  if (!globalForDatabase.bookshelfPool) {
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) {
      throw new Error("DATABASE_URL is not configured.");
    }

    globalForDatabase.bookshelfPool = new Pool({
      connectionString,
      max: 10,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 5_000,
    });
  }

  return globalForDatabase.bookshelfPool;
}
