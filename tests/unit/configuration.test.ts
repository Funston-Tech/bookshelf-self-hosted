import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";

test("the local services use persistent storage and an imported realm without secrets", async () => {
  const compose = await readFile(new URL("../../compose.yaml", import.meta.url), "utf8");
  const realm = JSON.parse(
    await readFile(new URL("../../auth/bookshelf-realm.json", import.meta.url), "utf8"),
  ) as {
    users: Array<{ credentials: unknown[] }>;
    clients: Array<{ clientId: string; publicClient: boolean; secret?: string }>;
  };

  assert.match(compose, /postgres-data:\/var\/lib\/postgresql\/data/);
  assert.match(compose, /start-dev", "--import-realm/);
  assert.ok(realm.users.every((user) => user.credentials.length === 0));
  assert.ok(
    realm.clients.some(
      (client) =>
        client.clientId === "bookshelf" && client.publicClient && !client.secret,
    ),
  );
});

test("schema and synthetic seed files are present", async () => {
  const migration = await readFile(
    new URL("../../db/migrations/001_initial.sql", import.meta.url),
    "utf8",
  );
  const seed = await readFile(new URL("../../db/seed.sql", import.meta.url), "utf8");

  assert.match(migration, /REFERENCES books\(id\) ON DELETE CASCADE/);
  assert.match(seed, /The Left Hand of Darkness/);
  assert.match(seed, /current_setting\('bookshelf.seed_owner'\)/);
});
