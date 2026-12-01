import { readdir, readFile } from "node:fs/promises";
import { Pool } from "pg";
import { delay, requiredEnv } from "./env";

const pool = new Pool({ connectionString: requiredEnv("DATABASE_URL") });

async function waitForDatabase(): Promise<void> {
  for (let attempt = 0; attempt < 30; attempt += 1) {
    try {
      await pool.query("SELECT 1");
      return;
    } catch (error) {
      if (attempt === 29) throw error;
      await delay(1_000);
    }
  }
}

async function migrate(): Promise<void> {
  await waitForDatabase();
  const client = await pool.connect();
  try {
    await client.query("SELECT pg_advisory_lock(480617221)");
    await client.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        version TEXT PRIMARY KEY,
        applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
      )
    `);

    const directory = new URL("../db/migrations/", import.meta.url);
    const files = (await readdir(directory))
      .filter((file) => file.endsWith(".sql"))
      .sort();

    for (const version of files) {
      const applied = await client.query(
        "SELECT 1 FROM schema_migrations WHERE version = $1",
        [version],
      );
      if (applied.rowCount === 1) {
        console.log(`${version}: already applied`);
        continue;
      }

      const sql = await readFile(new URL(version, directory), "utf8");
      await client.query("BEGIN");
      try {
        await client.query(sql);
        await client.query("INSERT INTO schema_migrations (version) VALUES ($1)", [version]);
        await client.query("COMMIT");
        console.log(`${version}: applied`);
      } catch (error) {
        await client.query("ROLLBACK");
        throw error;
      }
    }
  } finally {
    await client.query("SELECT pg_advisory_unlock(480617221)");
    client.release();
  }
}

async function main(): Promise<void> {
  try {
    await migrate();
  } finally {
    await pool.end();
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
