import { getPool } from "@/lib/db";
import {
  errorResponse,
  jsonBody,
  mutationRoute,
  parseId,
  requireOwnerId,
  route,
} from "@/lib/http";
import { parseUpdateNote } from "@/lib/inputs";
import { LibraryRepository } from "@/lib/library-repository";

type Context = { params: Promise<{ id: string }> };

export async function GET(_request: Request, context: Context): Promise<Response> {
  return route(async () => {
    const ownerId = await requireOwnerId();
    if (!ownerId) return errorResponse("Sign in required.", 401);
    const id = parseId((await context.params).id);
    if (!id) return errorResponse("Note not found.", 404);

    const note = await new LibraryRepository(getPool()).getNote(ownerId, id);
    return note
      ? Response.json(note, { headers: { "Cache-Control": "no-store" } })
      : errorResponse("Note not found.", 404);
  });
}

export async function PATCH(request: Request, context: Context): Promise<Response> {
  return mutationRoute(request, async () => {
    const ownerId = await requireOwnerId();
    if (!ownerId) return errorResponse("Sign in required.", 401);
    const id = parseId((await context.params).id);
    if (!id) return errorResponse("Note not found.", 404);

    const parsed = parseUpdateNote(await jsonBody(request));
    if ("error" in parsed) return errorResponse(parsed.error, 400);

    const note = await new LibraryRepository(getPool()).updateNote(
      ownerId,
      id,
      parsed.data,
    );
    return note ? Response.json(note) : errorResponse("Note not found.", 404);
  });
}

export async function DELETE(request: Request, context: Context): Promise<Response> {
  return mutationRoute(request, async () => {
    const ownerId = await requireOwnerId();
    if (!ownerId) return errorResponse("Sign in required.", 401);
    const id = parseId((await context.params).id);
    if (!id) return errorResponse("Note not found.", 404);

    const deleted = await new LibraryRepository(getPool()).deleteNote(ownerId, id);
    return deleted
      ? new Response(null, { status: 204 })
      : errorResponse("Note not found.", 404);
  });
}
