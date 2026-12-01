import assert from "node:assert/strict";
import { test } from "node:test";
import {
  parseCreateBook,
  parseCreateNote,
  parseUpdateBook,
  parseUpdateNote,
} from "../../lib/inputs";
import { parseId } from "../../lib/http";

test("book input is trimmed and defaults to no rating", () => {
  assert.deepEqual(
    parseCreateBook({ title: "  A book  ", author: "  A writer ", status: "reading" }),
    {
      data: { title: "A book", author: "A writer", status: "reading", rating: null },
    },
  );
});

test("book input rejects missing text, unknown statuses, and invalid ratings", () => {
  for (const input of [
    { title: "", author: "Writer", status: "reading" },
    { title: "Book", author: "Writer", status: "paused" },
    { title: "Book", author: "Writer", status: "reading", rating: 2.5 },
    { title: "Book", author: "Writer", status: "reading", rating: 6 },
    { title: "Book", author: "Writer", status: "reading", rating: "5" },
  ]) {
    assert.ok("error" in parseCreateBook(input));
  }
});

test("book updates accept individual fields and an explicit null rating", () => {
  assert.deepEqual(parseUpdateBook({ status: "finished" }), {
    data: { status: "finished" },
  });
  assert.deepEqual(parseUpdateBook({ rating: null }), { data: { rating: null } });
  assert.ok("error" in parseUpdateBook({}));
  assert.ok("error" in parseUpdateBook({ title: "   " }));
});

test("note input validates optional page numbers", () => {
  assert.deepEqual(parseCreateNote({ body: "  A useful line ", page: null }), {
    data: { body: "A useful line", page: null },
  });
  assert.deepEqual(parseCreateNote({ body: "A useful line", page: 42 }), {
    data: { body: "A useful line", page: 42 },
  });
  for (const page of [-1, 0, 1.5, 1_000_001, "42"]) {
    assert.ok("error" in parseCreateNote({ body: "Note", page }));
  }
});

test("note updates support clearing the page without changing the body", () => {
  assert.deepEqual(parseUpdateNote({ page: null }), { data: { page: null } });
  assert.deepEqual(parseUpdateNote({ body: " Revised " }), {
    data: { body: "Revised" },
  });
  assert.ok("error" in parseUpdateNote({}));
});

test("resource IDs are positive safe integers", () => {
  assert.equal(parseId("42"), 42);
  for (const id of ["0", "-1", "1.5", "abc", "01", "9007199254740992"]) {
    assert.equal(parseId(id), null);
  }
});
