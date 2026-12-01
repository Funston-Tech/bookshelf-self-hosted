import type { Pool } from "pg";
import type { Book, Library, Note } from "@/store/schema";
import type {
  CreateBookInput,
  CreateNoteInput,
  UpdateBookInput,
  UpdateNoteInput,
} from "./inputs";

type BookRow = {
  id: string;
  title: string;
  author: string;
  status: Book["status"];
  rating: number | null;
  added_at: Date;
};

type NoteRow = {
  id: string;
  book_id: string;
  body: string;
  page: number | null;
  created_at: Date;
};

type LibraryRow = BookRow & {
  book_id: string;
  note_id: string | null;
  note_body: string | null;
  note_page: number | null;
  note_created_at: Date | null;
};

function timestamp(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

function book(row: BookRow): Book {
  return {
    id: Number(row.id),
    title: row.title,
    author: row.author,
    status: row.status,
    rating: row.rating === null ? null : Number(row.rating),
    addedAt: timestamp(row.added_at),
  };
}

function note(row: NoteRow): Note {
  return {
    id: Number(row.id),
    bookId: Number(row.book_id),
    body: row.body,
    page: row.page,
    createdAt: timestamp(row.created_at),
  };
}

export class LibraryRepository {
  constructor(private readonly database: Pool) {}

  async getLibrary(ownerId: string): Promise<Library> {
    const result = await this.database.query<LibraryRow>(
      `SELECT
         b.id AS book_id, b.title, b.author, b.status, b.rating, b.added_at,
         n.id AS note_id, n.body AS note_body, n.page AS note_page,
         n.created_at AS note_created_at
       FROM books AS b
       LEFT JOIN book_notes AS n ON n.book_id = b.id
       WHERE b.owner_id = $1
       ORDER BY b.added_at DESC, b.id DESC, n.created_at, n.id`,
      [ownerId],
    );

    const books = new Map<number, Book>();
    const notes: Note[] = [];
    for (const row of result.rows) {
      const currentBook = book({ ...row, id: row.book_id });
      books.set(currentBook.id, currentBook);
      if (row.note_id !== null) {
        notes.push(
          note({
            id: row.note_id,
            book_id: row.book_id,
            body: row.note_body ?? "",
            page: row.note_page,
            created_at: row.note_created_at ?? row.added_at,
          }),
        );
      }
    }

    return { books: [...books.values()], notes };
  }

  async getBook(ownerId: string, id: number): Promise<Book | null> {
    const result = await this.database.query<BookRow>(
      `SELECT id::text, title, author, status, rating, added_at
       FROM books WHERE owner_id = $1 AND id = $2`,
      [ownerId, id],
    );
    return result.rows[0] ? book(result.rows[0]) : null;
  }

  async createBook(ownerId: string, input: CreateBookInput): Promise<Book> {
    const result = await this.database.query<BookRow>(
      `INSERT INTO books (owner_id, title, author, status, rating)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id::text, title, author, status, rating, added_at`,
      [ownerId, input.title, input.author, input.status, input.rating],
    );
    return book(result.rows[0]);
  }

  async updateBook(
    ownerId: string,
    id: number,
    input: UpdateBookInput,
  ): Promise<Book | null> {
    const assignments: string[] = [];
    const values: unknown[] = [ownerId, id];
    for (const column of ["title", "author", "status", "rating"] as const) {
      if (input[column] !== undefined) {
        values.push(input[column]);
        assignments.push(`${column} = $${values.length}`);
      }
    }

    const result = await this.database.query<BookRow>(
      `UPDATE books SET ${assignments.join(", ")}
       WHERE owner_id = $1 AND id = $2
       RETURNING id::text, title, author, status, rating, added_at`,
      values,
    );
    return result.rows[0] ? book(result.rows[0]) : null;
  }

  async deleteBook(ownerId: string, id: number): Promise<boolean> {
    const result = await this.database.query(
      "DELETE FROM books WHERE owner_id = $1 AND id = $2",
      [ownerId, id],
    );
    return result.rowCount === 1;
  }

  async listNotes(ownerId: string, bookId: number): Promise<Note[] | null> {
    const parent = await this.getBook(ownerId, bookId);
    if (!parent) return null;

    const result = await this.database.query<NoteRow>(
      `SELECT n.id::text, n.book_id::text, n.body, n.page, n.created_at
       FROM book_notes AS n
       JOIN books AS b ON b.id = n.book_id
       WHERE b.owner_id = $1 AND n.book_id = $2
       ORDER BY n.created_at, n.id`,
      [ownerId, bookId],
    );
    return result.rows.map(note);
  }

  async getNote(ownerId: string, id: number): Promise<Note | null> {
    const result = await this.database.query<NoteRow>(
      `SELECT n.id::text, n.book_id::text, n.body, n.page, n.created_at
       FROM book_notes AS n
       JOIN books AS b ON b.id = n.book_id
       WHERE b.owner_id = $1 AND n.id = $2`,
      [ownerId, id],
    );
    return result.rows[0] ? note(result.rows[0]) : null;
  }

  async createNote(
    ownerId: string,
    bookId: number,
    input: CreateNoteInput,
  ): Promise<Note | null> {
    const result = await this.database.query<NoteRow>(
      `INSERT INTO book_notes (book_id, body, page)
       SELECT id, $2, $3 FROM books WHERE id = $1 AND owner_id = $4
       RETURNING id::text, book_id::text, body, page, created_at`,
      [bookId, input.body, input.page, ownerId],
    );
    return result.rows[0] ? note(result.rows[0]) : null;
  }

  async updateNote(
    ownerId: string,
    id: number,
    input: UpdateNoteInput,
  ): Promise<Note | null> {
    const assignments: string[] = [];
    const values: unknown[] = [ownerId, id];
    if (input.body !== undefined) {
      values.push(input.body);
      assignments.push(`body = $${values.length}`);
    }
    if (input.page !== undefined) {
      values.push(input.page);
      assignments.push(`page = $${values.length}`);
    }

    const result = await this.database.query<NoteRow>(
      `UPDATE book_notes AS n SET ${assignments.join(", ")}
       FROM books AS b
       WHERE n.book_id = b.id AND b.owner_id = $1 AND n.id = $2
       RETURNING n.id::text, n.book_id::text, n.body, n.page, n.created_at`,
      values,
    );
    return result.rows[0] ? note(result.rows[0]) : null;
  }

  async deleteNote(ownerId: string, id: number): Promise<boolean> {
    const result = await this.database.query(
      `DELETE FROM book_notes AS n USING books AS b
       WHERE n.book_id = b.id AND b.owner_id = $1 AND n.id = $2`,
      [ownerId, id],
    );
    return result.rowCount === 1;
  }
}
