/** Shapes shared by the HTTP API and the browser. */

export const STATUSES = ["want-to-read", "reading", "finished"] as const;

export type Status = (typeof STATUSES)[number];

export type Book = {
  id: number;
  title: string;
  author: string;
  status: Status;
  rating: number | null;
  addedAt: string;
};

export type Note = {
  id: number;
  bookId: number;
  body: string;
  page: number | null;
  createdAt: string;
};

/** One reader's books and their child notes. */
export type Library = {
  books: Book[];
  notes: Note[];
};

export const STATUS_LABELS: Record<string, string> = {
  "want-to-read": "Want to read",
  reading: "Reading",
  finished: "Finished",
};

export function isStatus(value: string): value is Status {
  return (STATUSES as readonly string[]).includes(value);
}

export function emptyLibrary(): Library {
  return { books: [], notes: [] };
}
