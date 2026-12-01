import { getPool } from "@/lib/db";
import { errorResponse, jsonBody, mutationRoute, requireOwnerId } from "@/lib/http";
import { parseCreateBook } from "@/lib/inputs";
import { LibraryRepository } from "@/lib/library-repository";

export async function POST(request: Request): Promise<Response> {
  return mutationRoute(request, async () => {
    const ownerId = await requireOwnerId();
    if (!ownerId) return errorResponse("Sign in required.", 401);

    const parsed = parseCreateBook(await jsonBody(request));
    if ("error" in parsed) return errorResponse(parsed.error, 400);

    const book = await new LibraryRepository(getPool()).createBook(
      ownerId,
      parsed.data,
    );
    return Response.json(book, { status: 201 });
  });
}
