import type { Library } from "./schema";

export type StoreSnapshot = {
  library: Library | null;
  status: "loading" | "ready" | "unauthorized" | "error";
  error: string | null;
};

const initialSnapshot: StoreSnapshot = {
  library: null,
  status: "loading",
  error: null,
};

let snapshot = initialSnapshot;
let loadPromise: Promise<void> | null = null;
let mutationQueue: Promise<void> = Promise.resolve();
const listeners = new Set<() => void>();

function emit(): void {
  for (const listener of listeners) listener();
}

async function errorMessage(response: Response): Promise<string> {
  try {
    const body = (await response.json()) as { error?: unknown };
    return typeof body.error === "string" ? body.error : "The request failed.";
  } catch {
    return "The request failed.";
  }
}

async function request(path: string, init?: RequestInit): Promise<Response> {
  const response = await fetch(path, {
    ...init,
    cache: "no-store",
    headers: init?.body
      ? { "Content-Type": "application/json", ...init.headers }
      : init?.headers,
  });

  if (response.status === 401) {
    snapshot = { library: null, status: "unauthorized", error: null };
    emit();
    throw new Error("Your session has expired. Sign in again.");
  }
  if (!response.ok) throw new Error(await errorMessage(response));
  return response;
}

export function refresh(): Promise<void> {
  if (loadPromise) return loadPromise;

  loadPromise = (async () => {
    try {
      const response = await request("/api/library");
      const library = (await response.json()) as Library;
      snapshot = { library, status: "ready", error: null };
    } catch (error) {
      if (snapshot.status !== "unauthorized") {
        snapshot = {
          library: null,
          status: "error",
          error: error instanceof Error ? error.message : "The shelf could not be loaded.",
        };
      }
    } finally {
      emit();
    }
  })().finally(() => {
    loadPromise = null;
  });

  return loadPromise;
}

export function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  if (snapshot.status === "loading" && !loadPromise) void refresh();
  return () => listeners.delete(listener);
}

export function getSnapshot(): StoreSnapshot {
  return snapshot;
}

export function getServerSnapshot(): StoreSnapshot {
  return initialSnapshot;
}

export function mutate(path: string, method: string, body?: unknown): Promise<void> {
  const operation = mutationQueue.then(async () => {
    await request(path, {
      method,
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    await refresh();
  });
  mutationQueue = operation.catch(() => undefined);
  return operation;
}

export function reset(): void {
  snapshot = initialSnapshot;
  mutationQueue = Promise.resolve();
  emit();
}
