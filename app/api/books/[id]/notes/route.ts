import { getPool } from "@/lib/db";
import {
  errorResponse,
  jsonBody,
  mutationRoute,
  parseId,
  requireOwnerId,
  route,
} from "@/lib/http";
import { parseCreateNote } from "@/lib/inputs";
import { LibraryRepository } from "@/lib/library-repository";

type Context = { params: Promise<{ id: string }> };

export async function GET(_request: Request, context: Context): Promise<Response> {
  return route(async () => {
    const ownerId = await requireOwnerId();
    if (!ownerId) return errorResponse("Sign in required.", 401);
    const bookId = parseId((await context.params).id);
    if (!bookId) return errorResponse("Book not found.", 404);

    const notes = await new LibraryRepository(getPool()).listNotes(ownerId, bookId);
    return notes
      ? Response.json(notes, { headers: { "Cache-Control": "no-store" } })
      : errorResponse("Book not found.", 404);
  });
}

export async function POST(request: Request, context: Context): Promise<Response> {
  return mutationRoute(request, async () => {
    const ownerId = await requireOwnerId();
    if (!ownerId) return errorResponse("Sign in required.", 401);
    const bookId = parseId((await context.params).id);
    if (!bookId) return errorResponse("Book not found.", 404);

    const parsed = parseCreateNote(await jsonBody(request));
    if ("error" in parsed) return errorResponse(parsed.error, 400);

    const note = await new LibraryRepository(getPool()).createNote(
      ownerId,
      bookId,
      parsed.data,
    );
    return note
      ? Response.json(note, { status: 201 })
      : errorResponse("Book not found.", 404);
  });
}
