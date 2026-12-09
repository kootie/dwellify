# Dwelify

Dwelify is a property discovery and management PWA. The application includes accounts, property listings, saved homes, viewing requests, landlord review, and role-protected administration. Rent is displayed in Kenyan shillings.

## Run locally

Use Node.js 24 and npm. In separate terminals:

```bash
npm install
npm run api
```

```bash
npm run dev
```

Open the Vite URL printed in the terminal (normally http://localhost:5173). The API listens on `127.0.0.1:3001`; Vite proxies `/api` requests to it. Without `DATABASE_URL`, the SQLite database is created as `dwelify.sqlite` in the project directory. Set `DATABASE_PATH` when starting the API and the admin command to use a different file. Back up the database using SQLite's backup facilities, particularly while the server is running.

The database starts empty. Create an account and submit a listing with a public image URL. New listings require approval by default. To grant administrator access, run this on the machine hosting the database after registering the account:

```bash
node promote-admin.mjs your-email@example.com
```

Reload the app and open Admin > Moderation to approve listings. Administrators can change the approval setting, manage account status, and review viewing requests. Owners can edit their own listings and respond to incoming viewing requests from Listings. Users can save published homes and request viewings from property details.

Existing browser-local demo data is not automatically migrated. It remains in the browser's local storage and is not shared with the new database.

## Checks

```bash
npm test
npm run build
```

The API integration tests use temporary SQLite and PGlite databases. PGlite exercises the PostgreSQL driver and SQL through the PostgreSQL wire protocol; it is not a substitute for testing against the production PostgreSQL service. The PWA caches its shell and same-origin assets, but never caches API responses. Actions require a connection; no offline submission queue is provided.

## Database recommendation

Use **managed PostgreSQL** for production, ideally with PostGIS when map-based radius or proximity searches are needed. Users, listings, saves, bookings, and moderation have relational constraints that fit PostgreSQL well; managed backups, transactions, concurrency, and operational monitoring make it a stronger multi-user production choice than a local SQLite file. Store listing photos in object storage and keep their URLs and metadata in the database.

The API supports PostgreSQL via `DATABASE_URL` and SQLite for local development. Choose a managed provider based on region, cost, backups, networking, and privacy requirements.

## Deploy on Vercel

Vercel builds the Vite frontend and serves `/api/*` through the Node.js function in `api/[...path].mjs`. Use Node.js 24 and a managed PostgreSQL database; the local SQLite file is not persistent on Vercel.

1. Provision PostgreSQL and run `npm run db:migrate` with `DATABASE_URL` set against that database. For existing SQLite data, follow the cutover procedure below.
2. In Vercel project settings, set `DATABASE_URL` to the PostgreSQL connection string and `APP_ORIGIN` to the exact HTTPS URL users will visit, without a trailing slash. Ensure `NODE_ENV` is `production`. Redeploy after changing environment variables.
3. Visit `https://your-domain/api/me`: a working anonymous response is JSON `null`. Then open the app and sign in or register.

`APP_ORIGIN` must match the browser origin exactly for requests that change data. Configure it for the intended domain and environment; Vercel preview URLs and additional domains need their own matching configuration. Restrict PostgreSQL connections and use provider-recommended TLS settings. Serverless instances have separate in-memory authentication limits, so configure distributed edge rate limiting as described below.

## PostgreSQL cutover

1. Provision an empty PostgreSQL database and configure a verified TLS connection according to the provider's instructions. Restrict its network access and keep credentials out of source control and shell history.
2. Stop writes to the SQLite application and take a verified SQLite backup. Keep the original database until the cutover has been checked.
3. Set `DATABASE_URL` in the environment and run `npm run db:migrate`. This creates the versioned schema and fails if existing application tables conflict.
4. To import the existing database, set `DATABASE_PATH` to the SQLite file and run `npm run db:import-sqlite -- --confirm-empty-target`. The import checks that the target is empty, runs in a transaction, preserves IDs and settings, and aborts on invalid data. Sessions are not copied; users must sign in again.
5. Check row counts, accounts, listings, saves, and bookings on the target. Start the API with `DATABASE_URL` set, configure backups and monitoring, then route traffic only after validation.

The import does not modify the source. It is intended for a one-time migration to an empty target, not for incremental synchronization. Run the same cutover and recovery procedure on a staging copy first.

## Security configuration

In production, set `NODE_ENV=production`, `DATABASE_URL`, and `APP_ORIGIN` to the exact HTTPS public origin, for example `https://dwelify.example`. The API refuses to start without these settings. Place it behind a trusted same-origin HTTPS reverse proxy and do not expose the API port publicly. Browser mutations require an exact `Origin` match and JSON request bodies where applicable. Cookies are HttpOnly, SameSite=Strict, and Secure in production; session tokens are hashed in the database, and sign-in rotates the current session. Existing SQLite sessions created before token hashing will no longer authenticate; users must sign in again.

Authentication attempts are limited per connecting IP in each API process. This is a basic local safeguard, not distributed abuse protection: behind a reverse proxy the API sees the proxy's address, so users may share a limit. Configure a trusted edge rate limiter and bot protection before deployment; do not blindly trust client-provided forwarding headers. Passwords use salted scrypt. Admin access is provisioned only through the server-side command, never public signup.

## Before public deployment

This remains an MVP, not a production-ready release. Before launch, add email verification, password reset, distributed abuse protection, administrator MFA and a security review; validate migrations and backups on the actual PostgreSQL service; add controlled image uploads; configure HTTPS, a same-origin reverse proxy, audit logging and monitoring; and run browser, accessibility, and device tests. Consider a managed authentication provider instead of expanding the current custom authentication. The Node API does not serve the built frontend. Map discovery, notifications, payment processing, and real rental contracts are not implemented. Android/iOS installation and offline updates still need physical-device and deployment testing. See [plan.md](plan.md) for the PWA rollout.