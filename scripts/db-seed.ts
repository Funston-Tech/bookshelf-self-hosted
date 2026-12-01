import { readFile } from "node:fs/promises";
import { Pool } from "pg";
import { DEMO_READER } from "./demo";
import { requiredEnv } from "./env";

const ownerId = DEMO_READER.ownerId;
const pool = new Pool({ connectionString: requiredEnv("DATABASE_URL") });

async function seed(): Promise<void> {
  const client = await pool.connect();
  try {
    const sql = await readFile(new URL("../db/seed.sql", import.meta.url), "utf8");
    await client.query("BEGIN");
    await client.query("SELECT set_config('bookshelf.seed_owner', $1, true)", [ownerId]);
    await client.query(sql);
    await client.query("COMMIT");
    console.log(`Synthetic books and notes are ready for ${ownerId}.`);
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
    await pool.end();
  }
}

seed().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
