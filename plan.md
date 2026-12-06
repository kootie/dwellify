# Dwelify PWA rollout plan

Implementation update: the MVP has an API for accounts, listings, saved homes,
viewing requests, and administrator controls, with SQLite and PostgreSQL
support. PostgreSQL cutover to a real service, further security hardening,
deployment, and device testing remain open. See README.md for current setup and
limitations; the historical checklist below predates the API implementation.

## Platform approach

Dwelify can launch on Android first and add iOS later. Both platforms can use
the same responsive web app and PWA; iOS-specific metadata, icons, install
guidance, and device checks can be added in a later phase without rebuilding
the product as a native app.

Android installation is supported by Chrome and other compatible browsers when
the site is served securely and meets browser installability checks. iOS users
typically install through Safari's **Share → Add to Home Screen** flow rather
than an Android-style install prompt.

## Android readiness status

- [x] Responsive React/Vite app and mobile navigation
- [x] Web app manifest linked from the document head
- [x] Manifest app identity, root scope/start URL, and standalone display mode
- [x] Square 192×192 and 512×512 Android launcher icons
- [x] Separate 512×512 maskable Android launcher icon
- [x] Service worker registered and core app/icon assets precached
- [x] Install button uses the browser install prompt when available
- [x] Fallback Android Chrome instructions when no native prompt is available
- [ ] Deploy to a stable HTTPS origin
- [ ] Test installation and standalone relaunch on a physical Android device
- [ ] Run Chrome DevTools/Lighthouse PWA installability checks on the deployed
  build

The local development app can be checked on the same computer, but visiting a
plain HTTP LAN address from an Android phone is not a substitute for HTTPS
deployment and does not qualify as a production service-worker/install test.

## Phase 1 — Android install and launch

1. Deploy the production build to a stable HTTPS domain with SPA fallback
   routing and the service worker served from the app root.
2. On Android Chrome, open the deployed site and confirm there are no manifest
   or service-worker errors in Chrome DevTools.
3. Use the app's **Install** action when Chrome exposes the native prompt. If
   it does not, follow the app's Chrome menu → **Install app** / **Add to Home
   screen** guidance.
4. Confirm the launcher icon is crisp, correctly cropped, and labelled
   “Dwelify”; launch it and verify standalone display and bottom navigation.
5. Test first install, close/reopen, uninstall/reinstall, and app update after
   a new deployment.

**Exit criteria:** Android users can install from the production HTTPS site,
launch Dwelify in a standalone window, and see the expected icon and theme.

## Phase 2 — Offline behavior and safe updates

- Replace the current broad “cache every successful GET” approach with an
  intentional strategy: precache the app shell and static assets, use network
  with an offline fallback for navigation, and cache public listing images/data
  only when appropriate.
- Avoid caching failed responses, private/admin API responses, or user-specific
  data in a shared cache. Define cache limits and eviction behavior for images.
- Provide clear offline and reconnect states. Keep local-only actions explicit;
  do not imply that a booking or listing was submitted to a server when it was
  not.
- Add a service-worker update flow so users can refresh when a new version is
  ready. Ensure cache version changes do not unexpectedly remove unrelated
  origin caches.
- Test first load, repeat load, offline launch, restored connectivity, and
  upgrade from an older cached version.

**Exit criteria:** The app shell opens offline after an online visit; stale or
failed requests do not look like successful submissions; upgrades do not leave
the app stuck on an old shell.

## Phase 3 — Mobile usability and accessibility

- Check Explore, saved homes, property details, listing creation, and admin
  screens at narrow phone widths and with larger text.
- Keep touch targets comfortably usable, account for notches/home indicators,
  and ensure dialogs and forms remain scrollable above the on-screen keyboard.
- Verify keyboard navigation, visible focus, screen-reader labels, color
  contrast, and reduced-motion behavior.
- Validate the mobile experience on a range of viewport sizes, including small
  phones and tablets, and both portrait and landscape where relevant.

**Exit criteria:** No page-wide horizontal overflow on the agreed mobile sizes;
primary flows remain usable with touch, keyboard, and assistive technology.

## Phase 4 — Add iOS support

- Add and validate iOS standalone/status-bar metadata and a suitable Apple
  touch icon.
- Show Safari-specific **Share → Add to Home Screen** instructions on iOS;
  do not rely on Android's `beforeinstallprompt` event there.
- Test installation, icon, standalone launch, safe areas, navigation, and
  offline behavior on physical iPhone/iPad devices and supported Safari
  versions.

**Exit criteria:** iOS Safari users have clear install guidance and the app
launches as expected from the Home Screen.

## Phase 5 — Production services and release checks

- Connect authentication, listings, bookings, and admin operations to a
  backend before treating local browser storage as shared or authoritative.
- Define what data, if any, may be stored offline and how it is synchronized.
- Add automated checks for manifest validity, service-worker registration,
  offline shell behavior, and responsive critical flows.
- Run a release checklist on supported Android/Chrome versions first, then
  supported iOS/Safari versions after Phase 4.

**Exit criteria:** Production builds pass the device checklist and do not
present demo/local-only data as production data.

## Not included in the initial Android release

- Google Play or Apple App Store packaging. A PWA does not require either
  store; store distribution can be considered later if product requirements
  call for it.
- Push notifications, background sync, and offline submission queues. These
  require server support, consent/permission UX, product requirements, and
  platform-specific testing.
