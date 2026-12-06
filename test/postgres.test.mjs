import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn, execFile } from "node:child_process";
import { promisify } from "node:util";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { scryptSync } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";

const execute = promisify(execFile);

test("PostgreSQL schema, SQLite import and API", async () => {
  const directory = mkdtempSync(join(tmpdir(), "dwelify-pg-test-"));
  const database = join(directory, "source.sqlite");
  const port = 35000 + Math.floor(Math.random() * 10000);
  const apiPort = port + 10000;
  const engine = await PGlite.create();
  const socket = new PGLiteSocketServer({ db: engine, host: "127.0.0.1", port, maxConnections: 10 });
  let server;
  try {
    await socket.start();
    const env = { ...process.env, NODE_ENV: "test", APP_ORIGIN: "", DATABASE_URL: `postgres://postgres:postgres@127.0.0.1:${port}/postgres`, DATABASE_PATH: database, PORT: String(apiPort), HOST: "127.0.0.1" };
    await execute(process.execPath, ["migrate.mjs"], { env });
    await execute(process.execPath, ["migrate.mjs"], { env });
    const source = new DatabaseSync(database);
    source.exec(`
      CREATE TABLE users (id INTEGER PRIMARY KEY, name TEXT, email TEXT, password TEXT, role TEXT, status TEXT);
      CREATE TABLE properties (id INTEGER PRIMARY KEY, owner_id INTEGER, title TEXT, location TEXT, price INTEGER, beds INTEGER, baths INTEGER, area INTEGER, image TEXT, status TEXT);
      CREATE TABLE saved (user_id INTEGER, property_id INTEGER);
      CREATE TABLE bookings (id INTEGER PRIMARY KEY, user_id INTEGER, property_id INTEGER, date TEXT, status TEXT);
      CREATE TABLE settings (id INTEGER PRIMARY KEY, listing_approval INTEGER);
      INSERT INTO properties VALUES (23, 42, 'Imported home', 'Nairobi', 80000, 2, 1, 90, 'https://example.com/image.jpg', 'Published');
      INSERT INTO saved VALUES (42, 23);
      INSERT INTO bookings VALUES (12, 42, 23, '2099-01-01', 'Pending');
      INSERT INTO settings VALUES (1, 0);
    `);
    source.prepare("INSERT INTO users VALUES (42, ?, ?, ?, 'admin', 'Active')").run("Owner", "owner@example.com", `salt:${scryptSync("secure-password", "salt", 64).toString("hex")}`);
    source.exec("INSERT INTO saved VALUES (999, 23)");
    source.close();
    await assert.rejects(execute(process.execPath, ["import-sqlite.mjs", "--confirm-empty-target"], { env }));
    assert.equal((await engine.query("SELECT COUNT(*)::int AS count FROM users")).rows[0].count, 0);
    const correction = new DatabaseSync(database);
    correction.exec("DELETE FROM saved WHERE user_id = 999");
    correction.close();
    await execute(process.execPath, ["import-sqlite.mjs", "--confirm-empty-target"], { env });
    await assert.rejects(execute(process.execPath, ["import-sqlite.mjs", "--confirm-empty-target"], { env }), /not empty/);
    assert.equal((await engine.query("SELECT listing_approval FROM settings WHERE id = 1")).rows[0].listing_approval, 0);
    assert.equal((await engine.query("SELECT COUNT(*)::int AS count FROM bookings")).rows[0].count, 1);
    server = spawn(process.execPath, ["server.mjs"], { env, stdio: ["ignore", "pipe", "pipe"] });
    await new Promise((resolve, reject) => {
      server.stdout.once("data", resolve);
      server.once("error", reject);
      server.once("exit", (code) => reject(new Error(`Server exited: ${code}`)));
    });
    const base = `http://127.0.0.1:${apiPort}`;
    const homes = await fetch(`${base}/api/properties`).then((response) => response.json());
    assert.equal(homes[0].title, "Imported home");
    const login = await fetch(`${base}/api/auth/login`, { method: "POST", headers: { Origin: base, "Content-Type": "application/json" }, body: JSON.stringify({ email: "owner@example.com", password: "secure-password" }) });
    assert.equal(login.status, 200);
    assert.equal((await login.json()).role, "admin");
    const registration = await fetch(`${base}/api/auth/register`, { method: "POST", headers: { Origin: base, "Content-Type": "application/json" }, body: JSON.stringify({ name: "Tenant", email: "tenant@example.com", password: "secure-password" }) });
    assert.equal(registration.status, 200);
    assert.equal((await registration.json()).id, 43);
    const cookie = registration.headers.get("set-cookie").split(";")[0];
    const saved = await fetch(`${base}/api/saved/23`, { method: "PUT", headers: { Origin: base, Cookie: cookie } });
    assert.equal(saved.status, 200);
    assert.deepEqual(await fetch(`${base}/api/saved`, { headers: { Cookie: cookie } }).then((response) => response.json()), [23]);
  } finally {
    if (server) { server.kill(); await new Promise((resolve) => server.once("exit", resolve)); }
    await socket.stop();
    await engine.close();
    rmSync(directory, { recursive: true, force: true });
  }
});