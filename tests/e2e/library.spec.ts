import { expect, test } from "@playwright/test";
import { DEMO_READER } from "../../scripts/demo";

const keycloakUsername = DEMO_READER.username;
const keycloakPassword = process.env.SEED_READER_PASSWORD;
if (!keycloakPassword) {
  throw new Error("SEED_READER_PASSWORD is required. Run npm run setup and npm run auth:seed.");
}
test.afterEach(async ({ page }) => {
  const libraryResponse = await page.request.get(apiUrl("/api/library"));
  if (libraryResponse.status() === 401) return;
  expect(libraryResponse.status()).toBe(200);
  const library = (await libraryResponse.json()) as {
    books: Array<{ id: number; title: string }>;
  };
  const testBooks = library.books.filter((book) => book.title.startsWith("Browser book "));
  for (const book of testBooks) {
    const response = await page.request.delete(apiUrl(`/api/books/${book.id}`));
    expect([204, 404]).toContain(response.status());
  }
});

function apiUrl(path: string): string {
  return new URL(path, process.env.AUTH_URL ?? "http://localhost:3000").toString();
}

test("unauthenticated API requests cannot read or write the shelf", async ({ request }) => {
  const read = await request.get(apiUrl("/api/library"));
  expect(read.status()).toBe(401);

  const write = await request.post(apiUrl("/api/books"), {
    data: { title: "Not saved", author: "Nobody", status: "reading" },
  });
  expect(write.status()).toBe(401);
});

test("an authenticated reader uses the shelf and notes through the live services", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.waitForURL(/\/realms\/bookshelf\/protocol\/openid-connect\/auth/);
  await page.locator("#username").fill(keycloakUsername);
  await page.locator("#password").fill(keycloakPassword);
  await page.locator("#kc-login").click();

  await page.waitForURL((url) => url.pathname === "/");
  await expect(page.getByRole("heading", { name: "Reading list" })).toBeVisible();
  await expect(page.getByRole("link", { name: /Piranesi/ })).toBeVisible();

  const title = `Browser book ${Date.now()}`;
  await page.getByRole("link", { name: "Add a book" }).click();
  await page.getByPlaceholder("Title").fill(title);
  await page.getByPlaceholder("Author").fill("Synthetic browser author");
  const createResponse = page.waitForResponse(
    (response) =>
      new URL(response.url()).pathname === "/api/books" &&
      response.request().method() === "POST",
  );
  await page.getByRole("button", { name: "Save", exact: true }).click();
  const createdBookResponse = await createResponse;
  expect(createdBookResponse.status()).toBe(201);
  const createdBook = (await createdBookResponse.json()) as { id: number };
  const bookId = String(createdBook.id);
  const bookPath = `/books/${bookId}`;
  const apiBookPath = `/api/books/${bookId}`;
  await page.waitForURL((url) => url.pathname === "/");
  await expect(page.getByRole("link", { name: new RegExp(title) })).toBeVisible();

  await page.getByRole("link", { name: new RegExp(title) }).click();
  await page.waitForURL((url) => url.pathname === bookPath);

  const statusResponse = page.waitForResponse(
    (response) =>
      new URL(response.url()).pathname === apiBookPath &&
      response.request().method() === "PATCH",
  );
  await page.getByLabel("Reading status").selectOption("finished");
  expect((await statusResponse).status()).toBe(200);
  await expect(page.getByLabel("Reading status")).toHaveValue("finished");

  await page.getByPlaceholder("Add a note").fill("A note saved through the API");
  await page.getByPlaceholder("Page").fill("42");
  const noteResponse = page.waitForResponse(
    (response) =>
      new URL(response.url()).pathname === `${apiBookPath}/notes` &&
      response.request().method() === "POST",
  );
  await page.getByRole("button", { name: "Save note" }).click();
  expect((await noteResponse).status()).toBe(201);
  await expect(page.getByText("p.42 — A note saved through the API")).toBeVisible();

  await page.reload();
  await expect(page.getByRole("heading", { name: title })).toBeVisible();
  await expect(page.getByLabel("Reading status")).toHaveValue("finished");
  await expect(page.getByText("p.42 — A note saved through the API")).toBeVisible();

  const notesResponse = await page.request.get(apiUrl(`${apiBookPath}/notes`));
  expect(notesResponse.status()).toBe(200);
  const notes = (await notesResponse.json()) as Array<{ id: number }>;
  expect(notes).toHaveLength(1);
  const noteUpdate = await page.request.patch(apiUrl(`/api/notes/${notes[0].id}`), {
    data: { body: "The revised child note", page: null },
  });
  expect(noteUpdate.status()).toBe(200);
  await page.reload();
  await expect(page.getByText("The revised child note")).toBeVisible();

  const bookDelete = await page.request.delete(apiUrl(apiBookPath));
  expect(bookDelete.status()).toBe(204);
  expect((await page.request.get(apiUrl(apiBookPath))).status()).toBe(404);
  await page.goto("/");
  await expect(page.getByRole("link", { name: new RegExp(title) })).toHaveCount(0);

  await page.getByRole("link", { name: "Sign out", exact: true }).click();
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await expect(page.getByRole("button", { name: "Sign in", exact: true })).toBeVisible();
  await page.goto(bookPath);
  await expect(page.getByRole("button", { name: "Sign in", exact: true })).toBeVisible();
});
