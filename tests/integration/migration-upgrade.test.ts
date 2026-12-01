import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { Pool } from "pg";
import { DEMO_READER } from "../../scripts/demo";
import { requiredEnv } from "../../scripts/env";

const legacySeed = `
  INSERT INTO books (owner_id, title, author, status, rating, added_at)
  SELECT '${DEMO_READER.ownerId}', seed.title, seed.author,
         seed.status, seed.rating, seed.added_at
  FROM (VALUES
    ('The Left Hand of Darkness', 'Ursula K. Le Guin', 'finished', 5,
     '2026-05-23T09:00:00Z'::timestamptz),
    ('Piranesi', 'Susanna Clarke', 'reading', NULL,
     '2026-07-01T09:00:00Z'::timestamptz),
    ('The Order of Time', 'Carlo Rovelli', 'want-to-read', NULL,
     '2026-07-13T09:00:00Z'::timestamptz),
    ('Station Eleven', 'Emily St. John Mandel', 'want-to-read', NULL,
     '2026-07-19T09:00:00Z'::timestamptz)
  ) AS seed(title, author, status, rating, added_at);

  INSERT INTO book_notes (book_id, body, page, created_at)
  SELECT books.id, seed.body, seed.page, seed.created_at
  FROM (VALUES
    ('The Left Hand of Darkness', 'The winter setting does so much work here.', 48,
     '2026-05-25T09:00:00Z'::timestamptz),
    ('The Left Hand of Darkness', 'Ended up rereading the last three chapters.', NULL,
     '2026-05-28T09:00:00Z'::timestamptz),
    ('Piranesi', 'Keeping a list of the statues as they come up.', 32,
     '2026-07-03T09:00:00Z'::timestamptz)
  ) AS seed(title, body, page, created_at)
  JOIN books ON books.owner_id = '${DEMO_READER.ownerId}' AND books.title = seed.title;
`;

test("the seed-key migration preserves the original seeded library", async () => {
  const pool = new Pool({ connectionString: requiredEnv("DATABASE_URL") });
  const client = await pool.connect();
  const schema = `integration_upgrade_${randomUUID().replaceAll("-", "")}`;

  try {
    await client.query("BEGIN");
    await client.query(`CREATE SCHEMA ${schema}`);
    await client.query(`SET LOCAL search_path TO ${schema}`);
    await client.query(
      await readFile(new URL("../../db/migrations/001_initial.sql", import.meta.url), "utf8"),
    );
    await client.query(legacySeed);
    await client.query(
      await readFile(new URL("../../db/migrations/002_seed_keys.sql", import.meta.url), "utf8"),
    );

    const backfilledBooks = await client.query(
      "SELECT count(*)::int AS count FROM books WHERE seed_key IS NOT NULL",
    );
    const backfilledNotes = await client.query(
      "SELECT count(*)::int AS count FROM book_notes WHERE seed_key IS NOT NULL",
    );
    assert.equal(backfilledBooks.rows[0].count, 4);
    assert.equal(backfilledNotes.rows[0].count, 3);

    await client.query("SELECT set_config('bookshelf.seed_owner', $1, true)", [
      DEMO_READER.ownerId,
    ]);
    const currentSeed = await readFile(new URL("../../db/seed.sql", import.meta.url), "utf8");
    await client.query(currentSeed);
    await client.query(currentSeed);

    const counts = await client.query(`
      SELECT
        (SELECT count(*)::int FROM books WHERE owner_id = '${DEMO_READER.ownerId}') AS books,
        (
          SELECT count(*)::int
          FROM book_notes
          JOIN books ON books.id = book_notes.book_id
          WHERE books.owner_id = '${DEMO_READER.ownerId}'
        ) AS notes
    `);
    assert.deepEqual(counts.rows[0], { books: 4, notes: 3 });
  } finally {
    await client.query("ROLLBACK");
    client.release();
    await pool.end();
  }
});
