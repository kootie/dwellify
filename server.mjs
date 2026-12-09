import { createServer } from "node:http";
import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { pathToFileURL } from "node:url";
import { openDatabase } from "./db.mjs";

if (process.env.NODE_ENV === "production") {
  let validOrigin = false;
  try {
    const origin = new URL(process.env.APP_ORIGIN);
    validOrigin = origin.protocol === "https:" && origin.origin === process.env.APP_ORIGIN;
  } catch { /* Missing or invalid origin. */ }
  if (!validOrigin || !process.env.DATABASE_URL) throw new Error("Production requires DATABASE_URL and an HTTPS APP_ORIGIN without a trailing slash.");
}
const { query, one, run } = openDatabase();
const deriveKey = promisify(scrypt);
const hash = async (password, salt = randomBytes(16).toString("hex")) => `${salt}:${(await deriveKey(password, salt, 64)).toString("hex")}`;
const verify = async (password, stored) => {
  const [salt, digest] = stored.split(":");
  const actual = await deriveKey(password, salt, 64);
  const expected = Buffer.from(digest, "hex");
  return actual.length === expected.length && timingSafeEqual(actual, expected);
};
const dummyHash = await hash(randomBytes(32).toString("hex"));
const hashToken = (token) => `sha256:${createHash("sha256").update(token).digest("hex")}`;
const attempts = new Map();
const limitAuth = (request) => {
  const now = Date.now();
  for (const [key, entry] of attempts) if (entry.expires <= now) attempts.delete(key);
  const key = request.socket.remoteAddress || "unknown";
  if (!attempts.has(key) && attempts.size >= 10000) fail(429, "Too many authentication attempts. Try again later.");
  const entry = attempts.get(key) || { count: 0, expires: now + 10 * 60 * 1000 };
  if (entry.count >= 10) fail(429, "Too many authentication attempts. Try again later.");
  entry.count += 1;
  attempts.set(key, entry);
};
const publicUser = (user) => user && ({ id: user.id, name: user.name, email: user.email, role: user.role, status: user.status });
const property = (row) => ({ ...row, area: `${row.area} sqm`, period: "/ month", tag: row.status === "Published" ? "Available" : row.status });
const json = (response, status, value, headers = {}) => {
  response.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store", ...headers });
  response.end(JSON.stringify(value));
};
const fail = (status, message) => { throw Object.assign(new Error(message), { status }); };
const idValue = (value) => {
  const id = Number(value);
  if (!Number.isInteger(id) || id < 1 || id > 2147483647) fail(400, "Invalid identifier.");
  return id;
};
const body = async (request) => {
  if (!/^application\/json(?:\s*;|$)/i.test(request.headers["content-type"] || "")) fail(415, "Content-Type must be application/json.");
  let data = "";
  if (request.body !== undefined) {
    data = typeof request.body === "string" ? request.body : JSON.stringify(request.body);
    if (data.length > 20000) fail(413, "Request is too large.");
  } else {
    for await (const chunk of request) {
      data += chunk;
      if (data.length > 20000) fail(413, "Request is too large.");
    }
  }
  try {
    const parsed = JSON.parse(data || "{}");
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) fail(400, "Invalid request.");
    return parsed;
  } catch (error) { if (error.status) throw error; fail(400, "Invalid request."); }
};
const cookie = (request) => (request.headers.cookie || "").split(";").map((part) => part.trim()).find((part) => part.startsWith("dwelify_session="))?.split("=")[1];
const currentUser = (request) => one("SELECT users.* FROM users JOIN sessions ON sessions.user_id = users.id WHERE sessions.token = ? AND sessions.expires > ? AND users.status = 'Active'", hashToken(cookie(request) || ""), Date.now());
const requireUser = async (request) => await currentUser(request) || fail(401, "Please sign in first.");
const requireAdmin = async (request) => { const user = await requireUser(request); if (user.role !== "admin") fail(403, "Admin access required."); return user; };
const sessionCookie = (token, maxAge) => `dwelify_session=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${maxAge}${process.env.NODE_ENV === "production" ? "; Secure" : ""}`;
const startSession = async (request, response, user) => {
  const token = randomBytes(32).toString("hex");
  const maxAge = 60 * 60 * 24 * 7;
  await run("DELETE FROM sessions WHERE expires <= ? OR token = ?", Date.now(), hashToken(cookie(request) || ""));
  await run("INSERT INTO sessions VALUES (?, ?, ?)", hashToken(token), user.id, Date.now() + maxAge * 1000);
  json(response, 200, publicUser(user), { "Set-Cookie": sessionCookie(token, maxAge) });
};
const validateProperty = (input) => {
  const title = String(input.title || "").trim();
  const location = String(input.location || "").trim();
  const image = String(input.image || "").trim();
  const price = Number(input.price), beds = Number(input.beds), baths = Number(input.baths), area = Number(input.area);
  let validImage = false;
  try { validImage = ["http:", "https:"].includes(new URL(image).protocol); } catch { /* Invalid URL. */ }
  if (!title || title.length > 120 || !location || location.length > 160 || !validImage || image.length > 2048 || !Number.isSafeInteger(price) || price < 1 || price > 2147483647 || !Number.isSafeInteger(area) || area < 1 || area > 2147483647 || !Number.isSafeInteger(beds) || beds < 0 || beds > 2147483647 || !Number.isSafeInteger(baths) || baths < 0 || baths > 2147483647) fail(400, "Enter valid property details and an image URL.");
  return { title, location, image, price, beds, baths, area };
};

const server = createServer(async (request, response) => {
  try {
    const url = new URL(request.url, "http://localhost");
    const path = url.pathname;
    const method = request.method;
    if (!path.startsWith("/api/")) return json(response, 404, { error: "Not found." });
    if (!["GET", "HEAD"].includes(method)) {
      const expectedOrigin = process.env.APP_ORIGIN || `http://${request.headers.host}`;
      if (request.headers.origin !== expectedOrigin) fail(403, "Invalid origin.");
    }

    if (path === "/api/auth/register" && method === "POST") {
      limitAuth(request);
      const input = await body(request);
      const name = String(input.name || "").trim(), email = String(input.email || "").trim().toLowerCase(), password = String(input.password || "");
      if (!name || name.length > 100 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254 || password.length < 10 || password.length > 200) fail(400, "Enter a name, valid email and password of at least 10 characters.");
      if (await one("SELECT id FROM users WHERE email = ?", email)) fail(409, "An account with this email already exists.");
      let result;
      try { result = await run("INSERT INTO users (name, email, password) VALUES (?, ?, ?)", name, email, await hash(password)); }
      catch (error) { if (error.code === "23505" || error.code === "ERR_SQLITE_ERROR" && /UNIQUE constraint failed/.test(error.message)) fail(409, "An account with this email already exists."); throw error; }
      return await startSession(request, response, await one("SELECT * FROM users WHERE id = ?", result.lastInsertRowid));
    }
    if (path === "/api/auth/login" && method === "POST") {
      limitAuth(request);
      const input = await body(request);
      const user = await one("SELECT * FROM users WHERE email = ?", String(input.email || "").trim().toLowerCase());
      const password = String(input.password || "");
      const valid = await verify(password.length <= 200 ? password : "", user?.password || dummyHash);
      if (!user || user.status !== "Active" || password.length > 200 || !valid) fail(401, "Invalid email or password, or account unavailable.");
      return await startSession(request, response, user);
    }
    if (path === "/api/auth/logout" && method === "POST") {
      await run("DELETE FROM sessions WHERE token = ?", hashToken(cookie(request) || ""));
      return json(response, 200, { ok: true }, { "Set-Cookie": sessionCookie("", 0) });
    }
    if (path === "/api/me" && method === "GET") return json(response, 200, publicUser(await currentUser(request)) || null);
    if (path === "/api/properties" && method === "GET") return json(response, 200, (await query("SELECT * FROM properties WHERE status = 'Published' ORDER BY id DESC")).map(property));
    if (path === "/api/my/properties" && method === "GET") return json(response, 200, (await query("SELECT * FROM properties WHERE owner_id = ? ORDER BY id DESC", (await requireUser(request)).id)).map(property));
    if (path === "/api/properties" && method === "POST") {
      const user = await requireUser(request), input = validateProperty(await body(request));
      const status = (await one("SELECT listing_approval FROM settings WHERE id = 1")).listing_approval ? "Pending" : "Published";
      const result = await run("INSERT INTO properties (owner_id, title, location, price, beds, baths, area, image, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)", user.id, input.title, input.location, input.price, input.beds, input.baths, input.area, input.image, status);
      return json(response, 201, property(await one("SELECT * FROM properties WHERE id = ?", result.lastInsertRowid)));
    }
    const propertyMatch = path.match(/^\/api\/properties\/(\d+)$/);
    if (propertyMatch && ["PUT", "DELETE"].includes(method)) {
      const user = await requireUser(request), existing = await one("SELECT * FROM properties WHERE id = ?", idValue(propertyMatch[1]));
      if (!existing) fail(404, "Property not found.");
      if (existing.owner_id !== user.id && user.role !== "admin") fail(403, "Not allowed.");
      if (method === "DELETE") { await run("DELETE FROM properties WHERE id = ?", existing.id); return json(response, 200, { ok: true }); }
      const input = validateProperty(await body(request));
      const status = user.role !== "admin" && (await one("SELECT listing_approval FROM settings WHERE id = 1")).listing_approval ? "Pending" : existing.status;
      await run("UPDATE properties SET title=?, location=?, price=?, beds=?, baths=?, area=?, image=?, status=? WHERE id=?", input.title, input.location, input.price, input.beds, input.baths, input.area, input.image, status, existing.id);
      return json(response, 200, property(await one("SELECT * FROM properties WHERE id = ?", existing.id)));
    }
    if (path === "/api/saved" && method === "GET") return json(response, 200, (await query("SELECT property_id FROM saved WHERE user_id = ?", (await requireUser(request)).id)).map((row) => row.property_id));
    const savedMatch = path.match(/^\/api\/saved\/(\d+)$/);
    if (savedMatch && ["PUT", "DELETE"].includes(method)) {
      const user = await requireUser(request), id = idValue(savedMatch[1]);
      if (method === "PUT") {
        if (!await one("SELECT id FROM properties WHERE id = ? AND status = 'Published'", id)) fail(404, "Property not found.");
        await run("INSERT OR IGNORE INTO saved VALUES (?, ?)", user.id, id);
      } else await run("DELETE FROM saved WHERE user_id = ? AND property_id = ?", user.id, id);
      return json(response, 200, { ok: true });
    }
    if (path === "/api/bookings" && method === "GET") return json(response, 200, await query("SELECT bookings.*, properties.title AS property, properties.location FROM bookings JOIN properties ON properties.id = bookings.property_id WHERE bookings.user_id = ? ORDER BY bookings.id DESC", (await requireUser(request)).id));
    if (path === "/api/landlord/bookings" && method === "GET") return json(response, 200, await query("SELECT bookings.id, bookings.date, bookings.status, properties.title AS property, users.name AS guest FROM bookings JOIN properties ON properties.id = bookings.property_id JOIN users ON users.id = bookings.user_id WHERE properties.owner_id = ? ORDER BY bookings.id DESC", (await requireUser(request)).id));
    const landlordBooking = path.match(/^\/api\/landlord\/bookings\/(\d+)$/);
    if (landlordBooking && method === "PATCH") {
      const user = await requireUser(request), input = await body(request);
      if (!["Confirmed", "Rejected"].includes(input.status)) fail(400, "Invalid status.");
      if (!(await run("UPDATE bookings SET status = ? WHERE id = ? AND property_id IN (SELECT id FROM properties WHERE owner_id = ?)", input.status, idValue(landlordBooking[1]), user.id)).changes) fail(404, "Booking not found.");
      return json(response, 200, { ok: true });
    }
    if (path === "/api/bookings" && method === "POST") {
      const user = await requireUser(request), input = await body(request), date = String(input.date || "");
      const parsedDate = new Date(`${date}T00:00:00Z`);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(parsedDate.getTime()) || parsedDate.toISOString().slice(0, 10) !== date || date < new Date().toISOString().slice(0, 10)) fail(400, "Choose a valid future date.");
      const propertyId = idValue(input.propertyId);
      if (!await one("SELECT id FROM properties WHERE id = ? AND status = 'Published'", propertyId)) fail(404, "Property not found.");
      const result = await run("INSERT INTO bookings (user_id, property_id, date) VALUES (?, ?, ?)", user.id, propertyId, date);
      return json(response, 201, { id: Number(result.lastInsertRowid) });
    }
    const bookingMatch = path.match(/^\/api\/bookings\/(\d+)$/);
    if (bookingMatch && method === "DELETE") {
      const user = await requireUser(request), booking = await one("SELECT * FROM bookings WHERE id = ?", idValue(bookingMatch[1]));
      if (!booking) fail(404, "Booking not found.");
      if (booking.user_id !== user.id && user.role !== "admin") fail(403, "Not allowed.");
      await run("DELETE FROM bookings WHERE id = ?", booking.id); return json(response, 200, { ok: true });
    }
    if (path === "/api/admin/data" && method === "GET") {
      await requireAdmin(request);
      return json(response, 200, { properties: (await query("SELECT * FROM properties ORDER BY id DESC")).map(property), users: await query("SELECT id, name, email, role, status FROM users ORDER BY id DESC"), bookings: await query("SELECT bookings.*, properties.title AS property, users.name AS guest FROM bookings JOIN properties ON properties.id = bookings.property_id JOIN users ON users.id = bookings.user_id ORDER BY bookings.id DESC"), listingApproval: Boolean((await one("SELECT listing_approval FROM settings WHERE id = 1")).listing_approval) });
    }
    const adminProperty = path.match(/^\/api\/admin\/properties\/(\d+)$/);
    if (adminProperty && method === "PATCH") {
      await requireAdmin(request); const input = await body(request);
      if (!["Published", "Rejected", "Pending"].includes(input.status)) fail(400, "Invalid status.");
      if (!(await run("UPDATE properties SET status = ? WHERE id = ?", input.status, idValue(adminProperty[1]))).changes) fail(404, "Property not found.");
      return json(response, 200, { ok: true });
    }
    const adminUser = path.match(/^\/api\/admin\/users\/(\d+)$/);
    if (adminUser && method === "PATCH") {
      const admin = await requireAdmin(request), input = await body(request), id = idValue(adminUser[1]);
      if (id === admin.id || !["Active", "Suspended"].includes(input.status)) fail(400, "Invalid account change.");
      if (!(await run("UPDATE users SET status = ? WHERE id = ?", input.status, id)).changes) fail(404, "User not found.");
      if (input.status === "Suspended") await run("DELETE FROM sessions WHERE user_id = ?", id);
      return json(response, 200, { ok: true });
    }
    const adminBooking = path.match(/^\/api\/admin\/bookings\/(\d+)$/);
    if (adminBooking && method === "PATCH") {
      await requireAdmin(request); const input = await body(request);
      if (!["Confirmed", "Rejected", "Pending"].includes(input.status)) fail(400, "Invalid status.");
      if (!(await run("UPDATE bookings SET status = ? WHERE id = ?", input.status, idValue(adminBooking[1]))).changes) fail(404, "Booking not found.");
      return json(response, 200, { ok: true });
    }
    if (path === "/api/admin/settings" && method === "PUT") {
      await requireAdmin(request); const input = await body(request);
      if (typeof input.listingApproval !== "boolean") fail(400, "Invalid setting.");
      await run("UPDATE settings SET listing_approval = ? WHERE id = 1", Number(input.listingApproval));
      return json(response, 200, { ok: true });
    }
    return json(response, 404, { error: "Not found." });
  } catch (error) {
    if (!error.status) console.error(error);
    return json(response, error.status || 500, { error: error.status ? error.message : "Server error." });
  }
});

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  server.listen(Number(process.env.PORT || 3001), process.env.HOST || "127.0.0.1", () => console.log(`Dwelify API listening on ${process.env.HOST || "127.0.0.1"}:${process.env.PORT || 3001}`));
}

export default server;