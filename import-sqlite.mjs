import { DatabaseSync } from "node:sqlite";
import pg from "pg";

if (!process.env.DATABASE_URL || !process.env.DATABASE_PATH || !process.argv.includes("--confirm-empty-target")) {
  throw new Error("Set DATABASE_URL and DATABASE_PATH, then pass --confirm-empty-target.");
}
const sqlite = new DatabaseSync(process.env.DATABASE_PATH, { readOnly: true });
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
const client = await pool.connect();
const tables = {
  users: ["id", "name", "email", "password", "role", "status"],
  properties: ["id", "owner_id", "title", "location", "price", "beds", "baths", "area", "image", "status"],
  saved: ["user_id", "property_id"],
  bookings: ["id", "user_id", "property_id", "date", "status"],
};
try {
  sqlite.exec("BEGIN");
  await client.query("BEGIN");
  await client.query("LOCK TABLE users, properties, saved, bookings, sessions, settings IN ACCESS EXCLUSIVE MODE");
  for (const table of [...Object.keys(tables), "sessions"]) {
    if ((await client.query(`SELECT 1 FROM ${table} LIMIT 1`)).rowCount) throw new Error(`Target ${table} is not empty; import aborted.`);
  }
  const settings = await client.query("SELECT id, listing_approval FROM settings");
  if (settings.rowCount !== 1 || settings.rows[0].id !== 1 || settings.rows[0].listing_approval !== 1) throw new Error("Target settings are not in their initial state; import aborted.");
  for (const [table, columns] of Object.entries(tables)) {
    const rows = sqlite.prepare(`SELECT ${columns.join(", ")} FROM ${table}`).all();
    const placeholders = columns.map((_, index) => `$${index + 1}`).join(", ");
    for (const row of rows) await client.query(`INSERT INTO ${table} (${columns.join(", ")}) VALUES (${placeholders})`, columns.map((column) => row[column]));
    console.log(`Imported ${rows.length} ${table} rows.`);
  }
  const sourceSettings = sqlite.prepare("SELECT listing_approval FROM settings WHERE id = 1").get();
  if (!sourceSettings) throw new Error("Source settings are missing; import aborted.");
  await client.query("UPDATE settings SET listing_approval = $1 WHERE id = 1", [sourceSettings.listing_approval]);
  for (const table of ["users", "properties", "bookings"]) {
    await client.query(`SELECT setval(pg_get_serial_sequence('${table}', 'id'), COALESCE(MAX(id), 1), COUNT(*) > 0) FROM ${table}`);
  }
  await client.query("COMMIT");
  sqlite.exec("COMMIT");
  console.log("Import complete. Existing sessions were not copied; users must sign in again.");
} catch (error) {
  await client.query("ROLLBACK");
  sqlite.exec("ROLLBACK");
  throw error;
} finally {
  sqlite.close();
  client.release();
  await pool.end();
}