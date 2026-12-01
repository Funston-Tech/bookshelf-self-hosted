import { getPool } from "@/lib/db";
import {
  errorResponse,
  jsonBody,
  mutationRoute,
  parseId,
  requireOwnerId,
  route,
} from "@/lib/http";
import { parseUpdateBook } from "@/lib/inputs";
import { LibraryRepository } from "@/lib/library-repository";

type Context = { params: Promise<{ id: string }> };

export async function GET(_request: Request, context: Context): Promise<Response> {
  return route(async () => {
    const ownerId = await requireOwnerId();
    if (!ownerId) return errorResponse("Sign in required.", 401);
    const id = parseId((await context.params).id);
    if (!id) return errorResponse("Book not found.", 404);

    const repository = new LibraryRepository(getPool());
    const book = await repository.getBook(ownerId, id);
    if (!book) return errorResponse("Book not found.", 404);
    const notes = await repository.listNotes(ownerId, id);
    return Response.json({ book, notes }, { headers: { "Cache-Control": "no-store" } });
  });
}

export async function PATCH(request: Request, context: Context): Promise<Response> {
  return mutationRoute(request, async () => {
    const ownerId = await requireOwnerId();
    if (!ownerId) return errorResponse("Sign in required.", 401);
    const id = parseId((await context.params).id);
    if (!id) return errorResponse("Book not found.", 404);

    const parsed = parseUpdateBook(await jsonBody(request));
    if ("error" in parsed) return errorResponse(parsed.error, 400);

    const book = await new LibraryRepository(getPool()).updateBook(
      ownerId,
      id,
      parsed.data,
    );
    return book ? Response.json(book) : errorResponse("Book not found.", 404);
  });
}

export async function DELETE(request: Request, context: Context): Promise<Response> {
  return mutationRoute(request, async () => {
    const ownerId = await requireOwnerId();
    if (!ownerId) return errorResponse("Sign in required.", 401);
    const id = parseId((await context.params).id);
    if (!id) return errorResponse("Book not found.", 404);

    const deleted = await new LibraryRepository(getPool()).deleteBook(ownerId, id);
    return deleted
      ? new Response(null, { status: 204 })
      : errorResponse("Book not found.", 404);
  });
}
