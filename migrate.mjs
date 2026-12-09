import { readFile } from "node:fs/promises";
import pg from "pg";

if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is required.");
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
const client = await pool.connect();
try {
  await client.query("BEGIN");
  await client.query("SELECT pg_advisory_xact_lock(1685546359)");
  await client.query("CREATE TABLE IF NOT EXISTS schema_migrations (version TEXT PRIMARY KEY)");
  const migration = "001_initial";
  const applied = await client.query("SELECT version FROM schema_migrations WHERE version = $1", [migration]);
  if (!applied.rowCount) {
    await client.query(await readFile(new URL(`./migrations/${migration}.sql`, import.meta.url), "utf8"));
    await client.query("INSERT INTO schema_migrations VALUES ($1)", [migration]);
    console.log(`Applied ${migration}.`);
  } else console.log("Schema is up to date.");
  await client.query("COMMIT");
} catch (error) {
  await client.query("ROLLBACK");
  throw error;
} finally {
  client.release();
  await pool.end();
}