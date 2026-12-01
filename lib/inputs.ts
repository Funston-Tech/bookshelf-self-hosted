import { isStatus } from "@/store/schema";

export type CreateBookInput = {
  title: string;
  author: string;
  status: string;
  rating: number | null;
};

export type UpdateBookInput = Partial<CreateBookInput>;

export type CreateNoteInput = {
  body: string;
  page: number | null;
};

export type UpdateNoteInput = Partial<CreateNoteInput>;

type Result<T> = { data: T } | { error: string };

function object(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function requiredText(
  value: unknown,
  field: string,
  maximum: number,
): Result<string> {
  if (typeof value !== "string" || !value.trim()) {
    return { error: `${field} is required.` };
  }
  const text = value.trim();
  if (text.length > maximum) {
    return { error: `${field} must be at most ${maximum} characters.` };
  }
  return { data: text };
}

function optionalText(
  value: unknown,
  field: string,
  maximum: number,
): Result<string> {
  return requiredText(value, field, maximum);
}

function rating(value: unknown): Result<number | null> {
  if (value === null || value === undefined) return { data: null };
  if (typeof value !== "number" || !Number.isInteger(value) || value < 1 || value > 5) {
    return { error: "Rating must be a whole number from 1 to 5, or null." };
  }
  return { data: value };
}

function status(value: unknown): Result<string> {
  if (typeof value !== "string" || !isStatus(value)) {
    return { error: "Status must be want-to-read, reading, or finished." };
  }
  return { data: value };
}

function page(value: unknown): Result<number | null> {
  if (value === null || value === undefined || value === "") return { data: null };
  if (
    typeof value !== "number" ||
    !Number.isInteger(value) ||
    value < 1 ||
    value > 1_000_000
  ) {
    return { error: "Page must be a whole number from 1 to 1000000, or null." };
  }
  return { data: value };
}

export function parseCreateBook(value: unknown): Result<CreateBookInput> {
  const source = object(value);
  if (!source) return { error: "A JSON object is required." };

  const title = requiredText(source.title, "Title", 300);
  if ("error" in title) return title;
  const author = requiredText(source.author, "Author", 300);
  if ("error" in author) return author;
  const bookStatus = status(source.status);
  if ("error" in bookStatus) return bookStatus;
  const bookRating = rating(source.rating);
  if ("error" in bookRating) return bookRating;

  return {
    data: {
      title: title.data,
      author: author.data,
      status: bookStatus.data,
      rating: bookRating.data,
    },
  };
}

export function parseUpdateBook(value: unknown): Result<UpdateBookInput> {
  const source = object(value);
  if (!source) return { error: "A JSON object is required." };

  const data: UpdateBookInput = {};
  if ("title" in source) {
    const parsed = optionalText(source.title, "Title", 300);
    if ("error" in parsed) return parsed;
    data.title = parsed.data;
  }
  if ("author" in source) {
    const parsed = optionalText(source.author, "Author", 300);
    if ("error" in parsed) return parsed;
    data.author = parsed.data;
  }
  if ("status" in source) {
    const parsed = status(source.status);
    if ("error" in parsed) return parsed;
    data.status = parsed.data;
  }
  if ("rating" in source) {
    const parsed = rating(source.rating);
    if ("error" in parsed) return parsed;
    data.rating = parsed.data;
  }

  return Object.keys(data).length > 0
    ? { data }
    : { error: "At least one book field is required." };
}

export function parseCreateNote(value: unknown): Result<CreateNoteInput> {
  const source = object(value);
  if (!source) return { error: "A JSON object is required." };

  const body = requiredText(source.body, "Note", 10_000);
  if ("error" in body) return body;
  const notePage = page(source.page);
  if ("error" in notePage) return notePage;

  return { data: { body: body.data, page: notePage.data } };
}

export function parseUpdateNote(value: unknown): Result<UpdateNoteInput> {
  const source = object(value);
  if (!source) return { error: "A JSON object is required." };

  const data: UpdateNoteInput = {};
  if ("body" in source) {
    const parsed = requiredText(source.body, "Note", 10_000);
    if ("error" in parsed) return parsed;
    data.body = parsed.data;
  }
  if ("page" in source) {
    const parsed = page(source.page);
    if ("error" in parsed) return parsed;
    data.page = parsed.data;
  }

  return Object.keys(data).length > 0
    ? { data }
    : { error: "At least one note field is required." };
}
