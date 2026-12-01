"use client";

import { createContext, useContext, useMemo, useSyncExternalStore } from "react";
import { signIn } from "@/app/actions/auth";
import type { Book, Note } from "./schema";
import {
  getServerSnapshot,
  getSnapshot,
  mutate,
  refresh,
  subscribe,
} from "./store";

export type { Book, Library, Note } from "./schema";
export { STATUSES, STATUS_LABELS, isStatus } from "./schema";

export type LibraryApi = {
  books: Book[];
  getBook: (id: number) => Book | null;
  notesFor: (bookId: number) => Note[];
  addBook: (input: { title: string; author: string; status: string }) => Promise<void>;
  addNote: (input: { bookId: number; body: string; page: number | null }) => Promise<void>;
  setStatus: (id: number, status: string) => Promise<void>;
};

const LibraryContext = createContext<LibraryApi | null>(null);

export function useLibrary(): LibraryApi {
  const api = useContext(LibraryContext);
  if (!api) throw new Error("useLibrary must be used inside <LibraryProvider>");
  return api;
}

export function LibraryProvider({ children }: { children: React.ReactNode }) {
  const state = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  const api = useMemo<LibraryApi | null>(() => {
    if (!state.library) return null;
    const library = state.library;

    return {
      books: library.books,
      getBook: (id) => library.books.find((book) => book.id === id) ?? null,
      notesFor: (bookId) =>
        library.notes.filter((note) => note.bookId === bookId),
      addBook: async (input) => {
        await mutate("/api/books", "POST", { ...input, rating: null });
      },
      addNote: async ({ bookId, ...input }) => {
        await mutate(`/api/books/${bookId}/notes`, "POST", input);
      },
      setStatus: async (id, status) => {
        await mutate(`/api/books/${id}`, "PATCH", { status });
      },
    };
  }, [state.library]);

  if (state.status === "unauthorized") {
    return (
      <main className="mx-auto max-w-2xl px-6 py-12">
        <h1 className="text-2xl font-semibold">Reading list</h1>
        <p className="mt-6 text-sm text-gray-500">
          Sign in to read and update your shelf.
        </p>
        <form action={signIn} className="mt-4">
          <button type="submit" className="text-sm underline">
            Sign in
          </button>
        </form>
      </main>
    );
  }

  if (state.status === "error") {
    return (
      <main className="mx-auto max-w-2xl px-6 py-12">
        <p className="text-sm text-gray-500">{state.error}</p>
        <button type="button" onClick={() => void refresh()} className="mt-4 text-sm underline">
          Try again
        </button>
      </main>
    );
  }

  if (!api) {
    return (
      <main className="mx-auto max-w-2xl px-6 py-12">
        <p className="text-sm text-gray-500">Loading your shelf…</p>
      </main>
    );
  }

  return <LibraryContext.Provider value={api}>{children}</LibraryContext.Provider>;
}
