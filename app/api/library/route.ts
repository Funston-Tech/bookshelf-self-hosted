import { getPool } from "@/lib/db";
import { errorResponse, requireOwnerId, route } from "@/lib/http";
import { LibraryRepository } from "@/lib/library-repository";

export async function GET(): Promise<Response> {
  return route(async () => {
    const ownerId = await requireOwnerId();
    if (!ownerId) return errorResponse("Sign in required.", 401);

    const library = await new LibraryRepository(getPool()).getLibrary(ownerId);
    return Response.json(library, { headers: { "Cache-Control": "no-store" } });
  });
}
