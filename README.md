# Bookshelf

A small app for tracking books to read, books being read, and finished books.
Each signed-in reader has a separate shelf. Books can have notes with an
optional page number.

The reading-list screens are backed by Next.js route handlers, PostgreSQL, and
Keycloak. Keycloak is the identity system of record; PostgreSQL is the library
system of record. The browser does not keep a second copy in local storage.

## Running locally

Requirements:

- Node.js 20.9 or newer
- Docker with the Compose plugin

Set up the application and its local services:

```bash
npm ci
npm run setup
docker compose up -d --wait
npm run db:migrate
npm run auth:seed
npm run db:seed
npm run dev
```

Open http://localhost:3000 and sign in as `reader`. `npm run setup` prints the
generated reader password once; it is also available as `SEED_READER_PASSWORD`
in the local `.env` file.

`npm run setup` creates `.env` with random database passwords, administrator
and reader passwords, and an application session secret. It refuses to
overwrite an existing `.env`. The file is ignored by Git and is created with
owner-only permissions. `.env.example` documents the configuration without
supplying secrets.

Compose starts PostgreSQL and Keycloak with health checks and loopback-only
ports. Their image versions and digests are pinned. PostgreSQL holds separate
`bookshelf` and `keycloak` databases in one named volume. The imported realm is
in `auth/bookshelf-realm.json`; it contains the OIDC client and synthetic
reader identity, but no password.

The OIDC client uses authorization code flow with PKCE. Auth.js keeps a
seven-day, HTTP-only application session cookie. The reader's Keycloak subject
is stored as `owner_id` on books; the application does not duplicate account
credentials in its database.

The realm does not allow self-registration. Additional accounts can be managed
at http://localhost:8080/admin/ using `KEYCLOAK_ADMIN_USER` and
`KEYCLOAK_ADMIN_PASSWORD` from `.env`. New accounts start with empty shelves;
the synthetic library is assigned only to the demo reader.

### Data and persistence

Migrations in `db/migrations/` create:

- `books`, including owner, title, author, status, rating, and added timestamp
- `book_notes`, including parent book, body, optional page, and created timestamp
- unique seed keys for repeatable synthetic setup
- `schema_migrations`, used by `npm run db:migrate`

Every note references its parent book with `ON DELETE CASCADE`. Repository
queries scope books and notes to the authenticated owner, including note
creation, updates, and deletes.

`npm run db:seed` adds four synthetic books and three notes. It can be run
repeatedly, including on a non-empty shelf, without duplicating seeds or
attaching seed notes to user-created books.

Useful commands:

```bash
docker compose ps
docker compose logs -f
docker compose down       # stop services and retain data
docker compose down -v    # stop services and delete both databases
```

After deleting the volume, run `docker compose up -d --wait`, the migrations,
and both seed commands again. Existing `.env` values can be reused.

## Browser and API flow

On load, the browser requests `/api/library`. Creating a book, changing its
status, or adding a note calls the corresponding JSON route and then re-reads
the library after the database write succeeds. Reloading the page or signing
in on another device reads the same PostgreSQL records. No mutation is treated
as complete only in browser state.

The route surface is:

| Method and path | Behavior |
| --- | --- |
| `GET /api/library` | Read the signed-in reader's books and notes |
| `POST /api/books` | Create a book |
| `GET /api/books/:id` | Read one book and its notes |
| `PATCH /api/books/:id` | Update title, author, status, or rating |
| `DELETE /api/books/:id` | Delete a book and cascade to its notes |
| `GET /api/books/:id/notes` | List a book's notes |
| `POST /api/books/:id/notes` | Create a child note |
| `GET /api/notes/:id` | Read one note |
| `PATCH /api/notes/:id` | Update note body or page |
| `DELETE /api/notes/:id` | Delete one note |

Unauthenticated API reads and same-origin JSON writes receive `401`;
cross-origin or non-JSON writes can be rejected first with `403` or `415`.
Records belonging to a different reader are returned as `404`. Signing out
clears the application session; it does not end the Keycloak single sign-on
session.

## Checks

The offline CI check needs installed npm dependencies but no `.env`, running
services, account credentials, or service network access:

```bash
npm run check:offline
```

It runs ESLint, TypeScript, 15 unit tests, and a production build. The unit
tests cover input validation, resource IDs, write-request origin checks,
configuration invariants, and the browser store's HTTP reads, writes, error
handling, and session-expiry handling with mocked responses.

With PostgreSQL and Keycloak running and the demo reader seeded:

```bash
npm run test:integration
```

This applies pending migrations and runs six live tests covering Keycloak
token/userinfo behavior, book and note CRUD, owner isolation, foreign-key and
page constraints, parent-delete cascades, concurrent/repeated seeds on a
non-empty shelf, and upgrading an already-seeded database without duplication.

The browser tests use Playwright and start `npm run dev` when no local server
is already available:

```bash
npx playwright install chromium
npm run test:e2e
```

The browser installation is only needed when a compatible browser is not
already installed. `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` can select an existing
Chrome or Chromium executable instead. The two tests cover unauthenticated API
rejection and the live Keycloak sign-in/sign-out flow, seeded reads, creating a
book, changing status, creating and editing a note, persistence across page
reloads, and deleting the book.

## Layout

- `app/` — the existing reading-list screens, authentication action, and JSON routes
- `lib/` — OIDC/session setup, validation, PostgreSQL access, and the owner-scoped repository
- `store/` — shared data shapes and the API-backed browser store
- `auth/` — the imported Keycloak realm
- `db/` — database initialization, migrations, and synthetic seeds
- `scripts/` — local secret generation, migrations, and seed commands
- `tests/` — offline unit tests, live integration tests, and Playwright tests
