import { DEMO_READER } from "./demo";
import { delay, requiredEnv } from "./env";

const keycloakUrl = requiredEnv("KEYCLOAK_URL").replace(/\/$/, "");
const realm = "bookshelf";

async function waitForRealm(): Promise<void> {
  const url = `${keycloakUrl}/realms/${realm}/.well-known/openid-configuration`;
  for (let attempt = 0; attempt < 60; attempt += 1) {
    try {
      const response = await fetch(url);
      if (response.ok) return;
    } catch {
      // The service is still starting.
    }
    if (attempt === 59) throw new Error("Keycloak did not become ready in time.");
    await delay(2_000);
  }
}

async function responseError(response: Response, action: string): Promise<Error> {
  const detail = await response.text();
  return new Error(`${action} failed (${response.status}): ${detail}`);
}

async function seedReader(): Promise<void> {
  await waitForRealm();

  const tokenResponse = await fetch(
    `${keycloakUrl}/realms/master/protocol/openid-connect/token`,
    {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "password",
        client_id: "admin-cli",
        username: requiredEnv("KEYCLOAK_ADMIN_USER"),
        password: requiredEnv("KEYCLOAK_ADMIN_PASSWORD"),
      }),
    },
  );
  if (!tokenResponse.ok) {
    throw await responseError(tokenResponse, "Keycloak administrator sign-in");
  }
  const token = (await tokenResponse.json()) as { access_token?: string };
  if (!token.access_token) throw new Error("Keycloak returned no administrator token.");

  const ownerId = DEMO_READER.ownerId;
  const passwordResponse = await fetch(
    `${keycloakUrl}/admin/realms/${realm}/users/${encodeURIComponent(ownerId)}/reset-password`,
    {
      method: "PUT",
      headers: {
        Authorization: `Bearer ${token.access_token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        type: "password",
        value: requiredEnv("SEED_READER_PASSWORD"),
        temporary: false,
      }),
    },
  );
  if (!passwordResponse.ok) {
    throw await responseError(passwordResponse, "Demo reader password setup");
  }

  console.log(`The ${DEMO_READER.username} account is ready to sign in.`);
}

seedReader().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
