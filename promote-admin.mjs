import { openDatabase } from "./db.mjs";

const email = process.argv[2]?.trim().toLowerCase();
if (!email) {
  console.error("Usage: node promote-admin.mjs <registered-email>");
  process.exit(1);
}
const db = openDatabase();
const result = await db.run("UPDATE users SET role = 'admin' WHERE email = ?", email);
await db.close();
if (!result.changes) {
  console.error("Account not found. Register it first.");
  process.exit(1);
}
console.log(`Admin access granted to ${email}.`);