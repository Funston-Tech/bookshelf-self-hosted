import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { after, test } from "node:test";
import { Pool } from "pg";
import { LibraryRepository } from "../../lib/library-repository";
import { requiredEnv } from "../../scripts/env";

const pool = new Pool({ connectionString: requiredEnv("DATABASE_URL") });
const repository = new LibraryRepository(pool);

after(async () => {
  await pool.end();
});

function owner(label: string): string {
  return `integration-${label}-${randomUUID()}`;
}

function cleanup(...ownerIds: string[]): () => Promise<void> {
  return async () => {
    await pool.query("DELETE FROM books WHERE owner_id = ANY($1)", [ownerIds]);
  };
}

test("book and note CRUD ends in a cascading parent delete", async (t) => {
  const ownerId = owner("crud");
  t.after(cleanup(ownerId));

  assert.deepEqual(await repository.getLibrary(ownerId), { books: [], notes: [] });
  const created = await repository.createBook(ownerId, {
    title: "Integration book",
    author: "Synthetic author",
    status: "want-to-read",
    rating: null,
  });
  assert.ok(Number.isSafeInteger(created.id));
  assert.equal((await repository.getBook(ownerId, created.id))?.title, "Integration book");

  const updated = await repository.updateBook(ownerId, created.id, {
    title: "Updated integration book",
    status: "finished",
    rating: 4,
  });
  assert.equal(updated?.title, "Updated integration book");
  assert.equal(updated?.status, "finished");
  assert.equal(updated?.rating, 4);

  const firstNote = await repository.createNote(ownerId, created.id, {
    body: "First child note",
    page: 18,
  });
  assert.ok(firstNote);
  assert.equal(firstNote.bookId, created.id);
  assert.equal((await repository.getNote(ownerId, firstNote.id))?.page, 18);

  const revised = await repository.updateNote(ownerId, firstNote.id, {
    body: "Revised child note",
    page: null,
  });
  assert.equal(revised?.body, "Revised child note");
  assert.equal(revised?.page, null);
  assert.equal(await repository.deleteNote(ownerId, firstNote.id), true);
  assert.equal(await repository.deleteNote(ownerId, firstNote.id), false);
  assert.equal(await repository.getNote(ownerId, firstNote.id), null);

  const cascadingNote = await repository.createNote(ownerId, created.id, {
    body: "Deleted with the parent",
    page: 99,
  });
  assert.ok(cascadingNote);
  assert.equal(await repository.deleteBook(ownerId, created.id), true);
  assert.equal(await repository.getBook(ownerId, created.id), null);
  const remaining = await pool.query(
    "SELECT 1 FROM book_notes WHERE id = ANY($1::bigint[])",
    [[firstNote.id, cascadingNote.id]],
  );
  assert.equal(remaining.rowCount, 0);
});

test("every parent and child operation is scoped to its owner", async (t) => {
  const firstOwner = owner("owner-a");
  const secondOwner = owner("owner-b");
  t.after(cleanup(firstOwner, secondOwner));

  const firstBook = await repository.createBook(firstOwner, {
    title: "Private book",
    author: "First owner",
    status: "reading",
    rating: null,
  });
  const secondBook = await repository.createBook(secondOwner, {
    title: "Other book",
    author: "Second owner",
    status: "want-to-read",
    rating: null,
  });
  const privateNote = await repository.createNote(firstOwner, firstBook.id, {
    body: "Private note",
    page: 7,
  });
  assert.ok(privateNote);

  assert.equal(await repository.getBook(secondOwner, firstBook.id), null);
  assert.equal(await repository.listNotes(secondOwner, firstBook.id), null);
  assert.equal(
    await repository.createNote(secondOwner, firstBook.id, { body: "Not allowed", page: null }),
    null,
  );
  assert.equal(
    await repository.updateBook(secondOwner, firstBook.id, { status: "finished" }),
    null,
  );
  assert.equal(await repository.deleteBook(secondOwner, firstBook.id), false);
  assert.equal(await repository.getNote(secondOwner, privateNote.id), null);
  assert.equal(
    await repository.updateNote(secondOwner, privateNote.id, { body: "Not allowed" }),
    null,
  );
  assert.equal(await repository.deleteNote(secondOwner, privateNote.id), false);

  const secondLibrary = await repository.getLibrary(secondOwner);
  assert.deepEqual(secondLibrary.books.map((book) => book.id), [secondBook.id]);
  assert.deepEqual(secondLibrary.notes, []);
  assert.equal((await repository.getBook(firstOwner, firstBook.id))?.status, "reading");
  assert.equal((await repository.getNote(firstOwner, privateNote.id))?.body, "Private note");
});

test("PostgreSQL rejects orphan notes and invalid page numbers", async (t) => {
  const ownerId = owner("constraints");
  t.after(cleanup(ownerId));
  const parent = await repository.createBook(ownerId, {
    title: "Constraint book",
    author: "Synthetic author",
    status: "reading",
    rating: null,
  });

  await assert.rejects(
    pool.query("INSERT INTO book_notes (book_id, body) VALUES ($1, 'Orphan')", [
      parent.id + 1000,
    ]),
    (error: unknown) => {
      assert.equal((error as { code?: string }).code, "23503");
      return true;
    },
  );
  await assert.rejects(
    pool.query("INSERT INTO book_notes (book_id, body, page) VALUES ($1, 'Bad page', 0)", [
      parent.id,
    ]),
    (error: unknown) => {
      assert.equal((error as { code?: string }).code, "23514");
      return true;
    },
  );
});

test("synthetic seeds are repeatable on non-empty shelves and retain their own links", async (t) => {
  const ownerId = owner("seed");
  t.after(cleanup(ownerId));
  const sql = await readFile(new URL("../../db/seed.sql", import.meta.url), "utf8");
  const personalBook = await repository.createBook(ownerId, {
    title: "Piranesi",
    author: "A personal edition",
    status: "reading",
    rating: null,
  });

  async function seed(): Promise<void> {
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      await client.query("SELECT set_config('bookshelf.seed_owner', $1, true)", [ownerId]);
      await client.query(sql);
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }

  await Promise.all([seed(), seed()]);
  await seed();
  const library = await repository.getLibrary(ownerId);
  assert.equal(library.books.length, 5);
  assert.equal(library.notes.length, 3);
  assert.deepEqual(await repository.listNotes(ownerId, personalBook.id), []);
  const bookIds = new Set(library.books.map((book) => book.id));
  assert.ok(library.notes.every((note) => bookIds.has(note.bookId)));
});
