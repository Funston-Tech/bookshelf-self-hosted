import assert from "node:assert/strict";
import { test } from "node:test";
import { DEMO_READER } from "../../scripts/demo";
import { requiredEnv } from "../../scripts/env";

const keycloakUrl = requiredEnv("KEYCLOAK_URL").replace(/\/$/, "");

test("the realm issues tokens for the synthetic reader and returns its identity", async () => {
  const discoveryResponse = await fetch(
    `${keycloakUrl}/realms/bookshelf/.well-known/openid-configuration`,
  );
  assert.equal(discoveryResponse.ok, true);
  const discovery = (await discoveryResponse.json()) as {
    issuer: string;
    token_endpoint: string;
    userinfo_endpoint: string;
  };
  assert.equal(discovery.issuer, `${keycloakUrl}/realms/bookshelf`);

  const tokenResponse = await fetch(discovery.token_endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "password",
      client_id: "bookshelf",
      scope: "openid profile email",
      username: DEMO_READER.username,
      password: requiredEnv("SEED_READER_PASSWORD"),
    }),
  });
  if (!tokenResponse.ok) assert.fail(await tokenResponse.text());
  const token = (await tokenResponse.json()) as { access_token?: string };
  assert.ok(token.access_token);

  const userinfoResponse = await fetch(discovery.userinfo_endpoint, {
    headers: { Authorization: `Bearer ${token.access_token}` },
  });
  if (!userinfoResponse.ok) {
    assert.fail(`${userinfoResponse.status}: ${await userinfoResponse.text()}`);
  }
  const userinfo = (await userinfoResponse.json()) as {
    sub: string;
    preferred_username: string;
  };
  assert.equal(userinfo.sub, DEMO_READER.ownerId);
  assert.equal(userinfo.preferred_username, DEMO_READER.username);
});
