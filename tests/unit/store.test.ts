import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";
import type { Library } from "../../store/schema";
import {
  getSnapshot,
  mutate,
  refresh,
  reset,
} from "../../store/store";

const originalFetch = globalThis.fetch;
const library: Library = {
  books: [
    {
      id: 1,
      title: "A book",
      author: "A writer",
      status: "reading",
      rating: null,
      addedAt: "2026-07-01T09:00:00.000Z",
    },
  ],
  notes: [],
};

beforeEach(() => reset());
afterEach(() => {
  globalThis.fetch = originalFetch;
  reset();
});

test("the browser store reads the library from the authenticated API", async () => {
  const calls: string[] = [];
  globalThis.fetch = async (input) => {
    calls.push(String(input));
    return Response.json(library);
  };

  await refresh();

  assert.deepEqual(calls, ["/api/library"]);
  assert.equal(getSnapshot().status, "ready");
  assert.deepEqual(getSnapshot().library, library);
});

test("mutations reach the API and are followed by a fresh server read", async () => {
  const calls: Array<{ path: string; method: string; body?: unknown }> = [];
  globalThis.fetch = async (input, init) => {
    const path = String(input);
    const method = init?.method ?? "GET";
    const body = typeof init?.body === "string" ? JSON.parse(init.body) : undefined;
    calls.push({ path, method, body });

    if (path === "/api/library") {
      return Response.json({
        ...library,
        books: [{ ...library.books[0], status: "finished" }],
      });
    }
    return Response.json({ ...library.books[0], status: "finished" });
  };

  await mutate("/api/books/1", "PATCH", { status: "finished" });

  assert.deepEqual(calls, [
    { path: "/api/books/1", method: "PATCH", body: { status: "finished" } },
    { path: "/api/library", method: "GET", body: undefined },
  ]);
  assert.equal(getSnapshot().library?.books[0].status, "finished");
});

test("an expired API session replaces library data with the sign-in state", async () => {
  globalThis.fetch = async () => Response.json({ error: "Sign in required." }, { status: 401 });

  await refresh();

  assert.equal(getSnapshot().status, "unauthorized");
  assert.equal(getSnapshot().library, null);
});

test("API error messages are retained for retryable loading failures", async () => {
  globalThis.fetch = async () =>
    Response.json({ error: "Database unavailable." }, { status: 500 });

  await refresh();

  assert.equal(getSnapshot().status, "error");
  assert.equal(getSnapshot().error, "Database unavailable.");
});
