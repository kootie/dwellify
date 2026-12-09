import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";

test("accounts, permissions, listings and viewing requests", async () => {
  const directory = mkdtempSync(join(tmpdir(), "dwelify-test-"));
  const database = join(directory, "test.sqlite");
  const port = 35000 + Math.floor(Math.random() * 20000);
  const server = spawn(process.execPath, ["server.mjs"], { env: { ...process.env, NODE_ENV: "test", APP_ORIGIN: "", DATABASE_URL: "", DATABASE_PATH: database, PORT: String(port), HOST: "127.0.0.1" }, stdio: ["ignore", "pipe", "pipe"] });
  try {
    await new Promise((resolve, reject) => {
      server.stdout.once("data", resolve);
      server.once("error", reject);
      server.once("exit", (code) => reject(new Error(`Server exited: ${code}`)));
    });
    async function request(path, { method = "GET", data, cookie, origin = `http://127.0.0.1:${port}`, contentType = "application/json" } = {}) {
      const response = await fetch(`http://127.0.0.1:${port}/api${path}`, { method, headers: { ...(origin ? { Origin: origin } : {}), ...(data ? { "Content-Type": contentType } : {}), ...(cookie ? { Cookie: cookie } : {}) }, body: data ? JSON.stringify(data) : undefined });
      return { status: response.status, data: await response.json(), cookie: response.headers.get("set-cookie")?.split(";")[0] };
    }
    assert.equal((await request("/admin/data")).status, 401);
    assert.equal((await request("/auth/logout", { method: "POST", origin: "" })).status, 403);
    assert.equal((await request("/auth/logout", { method: "POST", origin: `https://127.0.0.1:${port}` })).status, 403);
    assert.equal((await request("/auth/register", { method: "POST", contentType: "text/plain", data: {} })).status, 415);
    const owner = await request("/auth/register", { method: "POST", data: { name: "Owner", email: "owner@example.com", password: "secure-password" } });
    const tenant = await request("/auth/register", { method: "POST", data: { name: "Tenant", email: "tenant@example.com", password: "secure-password" } });
    assert.equal(owner.status, 200);
    assert.equal(tenant.status, 200);
    const storedSession = new DatabaseSync(database, { readOnly: true });
    const token = storedSession.prepare("SELECT token FROM sessions WHERE user_id = ?").get(owner.data.id).token;
    storedSession.close();
    assert.match(token, /^sha256:[a-f0-9]{64}$/);
    assert.notEqual(token.slice(7), owner.cookie.split("=")[1]);
    assert.equal((await request("/admin/data", { cookie: tenant.cookie })).status, 403);
    assert.equal((await request("/auth/login", { method: "POST", data: { email: "owner@example.com", password: "wrong" } })).status, 401);

    const created = await request("/properties", { method: "POST", cookie: owner.cookie, data: { title: "Test home", location: "Nairobi", price: 50000, beds: 2, baths: 1, area: 80, image: "https://example.com/home.jpg" } });
    assert.equal(created.status, 201);
    assert.equal(created.data.status, "Pending");
    assert.equal((await request("/properties")).data.length, 0);
    assert.equal((await request(`/properties/${created.data.id}`, { method: "DELETE", cookie: tenant.cookie })).status, 403);
    const db = new DatabaseSync(database);
    db.prepare("UPDATE users SET role = 'admin' WHERE email = ?").run("owner@example.com");
    db.close();
    assert.equal((await request(`/admin/properties/${created.data.id}`, { method: "PATCH", cookie: owner.cookie, data: { status: "Published" } })).status, 200);
    assert.equal((await request("/properties")).data.length, 1);
    assert.equal((await request(`/saved/${created.data.id}`, { method: "PUT", cookie: tenant.cookie })).status, 200);
    assert.deepEqual((await request("/saved", { cookie: tenant.cookie })).data, [created.data.id]);
    assert.equal((await request("/bookings", { method: "POST", cookie: tenant.cookie, data: { propertyId: created.data.id, date: "bad" } })).status, 400);
    const booking = await request("/bookings", { method: "POST", cookie: tenant.cookie, data: { propertyId: created.data.id, date: "2099-12-01" } });
    assert.equal(booking.status, 201);
    assert.equal((await request("/landlord/bookings", { cookie: owner.cookie })).data.length, 1);
    assert.equal((await request(`/landlord/bookings/${booking.data.id}`, { method: "PATCH", cookie: tenant.cookie, data: { status: "Confirmed" } })).status, 404);
    assert.equal((await request(`/landlord/bookings/${booking.data.id}`, { method: "PATCH", cookie: owner.cookie, data: { status: "Confirmed" } })).status, 200);
    assert.equal((await request("/bookings", { cookie: tenant.cookie })).data[0].status, "Confirmed");
    assert.equal((await request("/auth/logout", { method: "POST", cookie: tenant.cookie })).status, 200);
    assert.equal((await request("/bookings", { cookie: tenant.cookie })).status, 401);
    for (let attempt = 0; attempt < 6; attempt++) {
      assert.equal((await request("/auth/login", { method: "POST", data: { email: "unknown@example.com", password: "wrong" } })).status, 401);
    }
    assert.equal((await request("/auth/login", { method: "POST", data: { email: "unknown@example.com", password: "wrong" } })).status, 429);
  } finally {
    server.kill();
    await new Promise((resolve) => server.once("exit", resolve));
    rmSync(directory, { recursive: true, force: true });
  }
});

test("Vercel API handler accepts parsed JSON bodies", async () => {
  const directory = mkdtempSync(join(tmpdir(), "dwelify-function-test-"));
  const previous = { NODE_ENV: process.env.NODE_ENV, DATABASE_URL: process.env.DATABASE_URL, DATABASE_PATH: process.env.DATABASE_PATH };
  process.env.NODE_ENV = "test";
  delete process.env.DATABASE_URL;
  process.env.DATABASE_PATH = join(directory, "test.sqlite");
  const { default: api } = await import("../api/[...path].mjs");
  const server = createServer(async (request, response) => {
    let data = "";
    for await (const chunk of request) data += chunk;
    if (data) request.body = JSON.parse(data);
    api.emit("request", request, response);
  });
  try {
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    const origin = `http://127.0.0.1:${server.address().port}`;
    const response = await fetch(`${origin}/api/auth/register`, {
      method: "POST",
      headers: { Origin: origin, "Content-Type": "application/json" },
      body: JSON.stringify({ name: "User", email: "user@example.com", password: "secure-password" }),
    });
    assert.equal(response.status, 200);
    assert.equal((await response.json()).email, "user@example.com");
    const oversized = await fetch(`${origin}/api/auth/register`, {
      method: "POST",
      headers: { Origin: origin, "Content-Type": "application/json" },
      body: JSON.stringify({ name: "x".repeat(20001) }),
    });
    assert.equal(oversized.status, 413);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
    rmSync(directory, { recursive: true, force: true });
  }
});