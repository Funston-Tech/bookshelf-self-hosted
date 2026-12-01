"use client";

import Link from "next/link";
import { STATUS_LABELS, useLibrary } from "@/store";

export default function Home() {
  const { books } = useLibrary();

  return (
    <main className="mx-auto max-w-2xl px-6 py-12">
      <div className="mb-8 flex items-baseline justify-between">
        <h1 className="text-2xl font-semibold">Reading list</h1>
        <div className="flex gap-4 text-sm">
          <Link href="/books/new" className="underline">
            Add a book
          </Link>
          <Link href="/api/auth/signout" prefetch={false} className="underline">
            Sign out
          </Link>
        </div>
      </div>

      {books.length === 0 ? (
        <p className="text-sm text-gray-500">
          Nothing here yet. Add the first book.
        </p>
      ) : (
        <ul className="divide-y divide-gray-200">
          {books.map((book) => (
            <li key={book.id} className="py-3">
              <Link href={`/books/${book.id}`} className="hover:underline">
                <span className="font-medium">{book.title}</span>
                <span className="text-gray-500"> — {book.author}</span>
              </Link>
              <div className="mt-1 text-xs text-gray-500">
                {STATUS_LABELS[book.status] ?? book.status}
                {book.rating ? ` · ${book.rating}/5` : ""}
              </div>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
