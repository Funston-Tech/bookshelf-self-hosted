import { auth } from "./auth";

export async function requireOwnerId(): Promise<string | null> {
  const session = await auth();
  return session?.user?.id ?? null;
}

export function errorResponse(message: string, status: number): Response {
  return Response.json({ error: message }, { status });
}

export function parseId(value: string): number | null {
  if (!/^[1-9]\d*$/.test(value)) return null;
  const id = Number(value);
  return Number.isSafeInteger(id) ? id : null;
}

export async function jsonBody(request: Request): Promise<unknown | null> {
  try {
    return await request.json();
  } catch {
    return null;
  }
}

export function validateMutationRequest(request: Request): Response | null {
  const expectedOrigin = process.env.AUTH_URL
    ? new URL(process.env.AUTH_URL).origin
    : new URL(request.url).origin;
  const origin = request.headers.get("origin");
  const fetchSite = request.headers.get("sec-fetch-site");

  if ((origin && origin !== expectedOrigin) || fetchSite === "cross-site") {
    return errorResponse("Cross-origin writes are not allowed.", 403);
  }

  if (["POST", "PUT", "PATCH"].includes(request.method)) {
    const contentType = request.headers.get("content-type")?.split(";", 1)[0].trim();
    if (contentType !== "application/json") {
      return errorResponse("Writes must use application/json.", 415);
    }
  }

  return null;
}

export async function route(handler: () => Promise<Response>): Promise<Response> {
  try {
    return await handler();
  } catch (error) {
    console.error("Library request failed", error);
    return errorResponse("The library could not complete that request.", 500);
  }
}

export async function mutationRoute(
  request: Request,
  handler: () => Promise<Response>,
): Promise<Response> {
  const rejection = validateMutationRequest(request);
  if (rejection) return rejection;
  return route(handler);
}
