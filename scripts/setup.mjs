import { randomBytes } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";

const password = () => randomBytes(24).toString("hex");
const values = {
  POSTGRES_PASSWORD: password(),
  BOOKSHELF_DB_PASSWORD: password(),
  KEYCLOAK_DB_PASSWORD: password(),
  KEYCLOAK_ADMIN_PASSWORD: password(),
  SEED_READER_PASSWORD: password(),
  AUTH_SECRET: randomBytes(32).toString("base64"),
};
values.DATABASE_URL =
  `postgresql://bookshelf:${values.BOOKSHELF_DB_PASSWORD}@localhost:5432/bookshelf`;

const template = readFileSync(new URL("../.env.example", import.meta.url), "utf8");
const contents = template
  .split("\n")
  .map((line) => {
    if (!line || line.startsWith("#")) return line;
    const separator = line.indexOf("=");
    if (separator === -1) return line;
    const key = line.slice(0, separator);
    return key in values ? `${key}=${values[key]}` : line;
  })
  .join("\n");

writeFileSync(new URL("../.env", import.meta.url), contents, {
  encoding: "utf8",
  flag: "wx",
  mode: 0o600,
});

console.log("Created .env with generated local secrets (mode 0600).");
console.log(`Demo reader sign-in: reader / ${values.SEED_READER_PASSWORD}`);
console.log("Keep this password; it is also stored as SEED_READER_PASSWORD in .env.");
