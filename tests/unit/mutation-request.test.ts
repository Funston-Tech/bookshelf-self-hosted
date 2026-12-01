import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";
import { validateMutationRequest } from "../../lib/http";

const previousAuthUrl = process.env.AUTH_URL;

beforeEach(() => {
  process.env.AUTH_URL = "http://localhost:3000";
});

afterEach(() => {
  if (previousAuthUrl === undefined) delete process.env.AUTH_URL;
  else process.env.AUTH_URL = previousAuthUrl;
});

function mutation(headers: Record<string, string> = {}, method = "POST"): Request {
  return new Request("http://localhost:3000/api/books", { method, headers });
}

test("same-origin JSON writes and non-browser API clients are accepted", () => {
  assert.equal(
    validateMutationRequest(
      mutation({ origin: "http://localhost:3000", "content-type": "application/json; charset=utf-8" }),
    ),
    null,
  );
  assert.equal(
    validateMutationRequest(mutation({ "content-type": "application/json" })),
    null,
  );
  assert.equal(
    validateMutationRequest(mutation({ origin: "http://localhost:3000" }, "DELETE")),
    null,
  );
});

test("cross-origin and cross-site writes are rejected", () => {
  const foreign = validateMutationRequest(
    mutation({ origin: "https://elsewhere.example", "content-type": "application/json" }),
  );
  assert.equal(foreign?.status, 403);

  const crossSite = validateMutationRequest(
    mutation({ "sec-fetch-site": "cross-site", "content-type": "application/json" }),
  );
  assert.equal(crossSite?.status, 403);
});

test("body-bearing writes require a JSON content type", () => {
  const response = validateMutationRequest(
    mutation({ origin: "http://localhost:3000", "content-type": "text/plain" }),
  );
  assert.equal(response?.status, 415);
});
