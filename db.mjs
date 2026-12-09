import { DatabaseSync } from "node:sqlite";
import pg from "pg";

const sqliteSchema = `
  PRAGMA foreign_keys = ON;
  PRAGMA journal_mode = WAL;
  CREATE TABLE IF NOT EXISTS users (id INTEGER PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL UNIQUE, password TEXT NOT NULL, role TEXT NOT NULL DEFAULT 'user', status TEXT NOT NULL DEFAULT 'Active');
  CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, expires INTEGER NOT NULL);
  CREATE TABLE IF NOT EXISTS properties (id INTEGER PRIMARY KEY, owner_id INTEGER NOT NULL REFERENCES users(id), title TEXT NOT NULL, location TEXT NOT NULL, price INTEGER NOT NULL, beds INTEGER NOT NULL, baths INTEGER NOT NULL, area INTEGER NOT NULL, image TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'Pending');
  CREATE TABLE IF NOT EXISTS saved (user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, property_id INTEGER NOT NULL REFERENCES properties(id) ON DELETE CASCADE, PRIMARY KEY(user_id, property_id));
  CREATE TABLE IF NOT EXISTS bookings (id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id), property_id INTEGER NOT NULL REFERENCES properties(id) ON DELETE CASCADE, date TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'Pending');
  CREATE TABLE IF NOT EXISTS settings (id INTEGER PRIMARY KEY CHECK(id = 1), listing_approval INTEGER NOT NULL DEFAULT 1);
  INSERT OR IGNORE INTO settings (id) VALUES (1);
`;

export function openDatabase() {
  if (process.env.DATABASE_URL) {
    const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
    const execute = async (sql, params) => {
      let index = 0;
      const statement = sql.replace(/\?/g, () => `$${++index}`)
        .replace(/^INSERT OR IGNORE INTO /i, "INSERT INTO ")
        .replace(/^(INSERT INTO saved VALUES \(\$1, \$2\))$/i, "$1 ON CONFLICT DO NOTHING");
      const returning = /^INSERT INTO (users|properties|bookings)\s/i.test(statement);
      const result = await pool.query(returning ? `${statement} RETURNING id` : statement, params);
      return { rows: result.rows, changes: result.rowCount, lastInsertRowid: result.rows[0]?.id };
    };
    return {
      query: async (sql, ...params) => (await execute(sql, params)).rows,
      one: async (sql, ...params) => (await execute(sql, params)).rows[0],
      run: async (sql, ...params) => execute(sql, params),
      close: () => pool.end(),
    };
  }
  const db = new DatabaseSync(process.env.DATABASE_PATH || "dwelify.sqlite");
  db.exec(sqliteSchema);
  return {
    query: async (sql, ...params) => db.prepare(sql).all(...params),
    one: async (sql, ...params) => db.prepare(sql).get(...params),
    run: async (sql, ...params) => db.prepare(sql).run(...params),
    close: async () => db.close(),
  };
}