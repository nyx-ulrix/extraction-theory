# Architecture decision records

The main technical choices in Extraction Theory, written up on 24 December 2026 from the code, its comments, [plan.md](../plan.md), [HANDOVER.md](../HANDOVER.md) and the commit history. Dates are when each change landed.

| # | Decision | Status |
|---|---|---|
| [1](#adr-1-store-everything-in-the-users-google-sheet) | Store everything in the user's Google Sheet | In use |
| [2](#adr-2-match-columns-by-header-name-and-write-raw-values) | Match columns by header name and write raw values | In use |
| [3](#adr-3-keep-sessions-alive-with-a-small-worker) | Keep sessions alive with a small Worker | In use |
| [4](#adr-4-sign-in-with-a-full-page-redirect) | Sign in with a full-page redirect | In use, replaced the popup |
| [5](#adr-5-keep-tokens-in-memory-and-a-copy-of-the-sheet-on-the-device) | Keep tokens in memory and a copy of the sheet on the device | In use |
| [6](#adr-6-share-coffees-through-the-url-fragment) | Share coffees through the URL fragment | In use |
| [7](#adr-7-use-the-visitors-own-ai-key) | Use the visitor's own AI key | In use |
| [8](#adr-8-a-service-worker-that-does-not-cache) | A service worker that does not cache | In use |
| [9](#adr-9-fail-a-build-without-the-worker-address) | Fail a build without the Worker address | In use |
| [10](#adr-10-record-the-demo-against-a-faked-google) | Record the demo against a faked Google | In use |

## ADR 1: Store everything in the user's Google Sheet

**21 October 2026**

- **Context.** A brew log is personal, and users may want to read or edit it outside the app. A database would need hosting, accounts and care for other people's data.
- **Decision.** The browser reads and writes a spreadsheet in the user's own Drive. The scope is `drive.file`, so the app sees only files it created. That scope also avoids Google's verification process.
- **Trade-off.** The data is readable, portable and never held by the app. Every save depends on Google and a connection, and there are no transactions: a brew and its pours are separate writes.

## ADR 2: Match columns by header name and write raw values

**21 October 2026**

- **Context.** Users can open the sheet and reorder or add columns, and older sheets lack columns that newer versions use.
- **Decision.** Before writing a row the app reads the live header row, finds each column by name and appends the missing ones. Updates touch only the columns in the record. Values are written with `RAW`, so Sheets never runs them as formulas. Imported text that looks like a formula also gets a leading `'`.
- **Trade-off.** Hand edits to the sheet are safe and new fields need no migration. Each save costs an extra read of the header row.

## ADR 3: Keep sessions alive with a small Worker

**22 October 2026**

- **Context.** Google gives a browser-only app an access token that lasts one hour and nothing to renew it with.
- **Decision.** A Cloudflare Worker holds the OAuth client secret, exchanges the sign-in code and keeps the refresh token in an HttpOnly, Secure, partitioned cookie. The page asks it for new access tokens. It answers only the origins in `ALLOWED_ORIGINS`.
- **Trade-off.** Users stay signed in for up to 180 days after last use. The app now has one server piece, though it never sees sheet data. The cookie is tied to `liewjiaen.com`, so sign-in does not persist on the default Firebase addresses.

## ADR 4: Sign in with a full-page redirect

**23 October 2026**

- **Context.** Sign-in first used Google's popup. On Android the popup's tab could outlive the app's tab, and the result was lost: one tester needed three taps to sign up.
- **Decision.** The whole page goes to the Worker, then to Google, then back with `?auth=`. A one-time state cookie ties the reply to the browser that started it.
- **Trade-off.** The flow no longer depends on two tabs. The app is unloaded on the way, so unsaved forms are kept in local storage and restored on return.

## ADR 5: Keep tokens in memory and a copy of the sheet on the device

**22 to 23 October 2026**

- **Context.** Anything in local storage can be read by a script running on the page. Loading six tabs before showing anything makes every visit wait.
- **Decision.** The access token lives only in a variable; versions that stored it are cleaned up on load. The sheet's contents are cached in local storage and shown at once, then refreshed.
- **Trade-off.** Nothing stored in the page can sign someone in, and known devices open straight into the library. Coffee data does stay on the device until sign-out or until another account signs in.

## ADR 6: Share coffees through the URL fragment

**22 October 2026**

- **Context.** Roasters should be able to print a code that opens a coffee and its recipe, but the app has no backend to store one.
- **Decision.** The coffee, chart and recipe are compacted, deflated and put after `#s=` in the link. Browsers do not send the fragment to the server. Decoded data is treated as untrusted: lengths are capped and recipe fields are whitelisted.
- **Trade-off.** Links need no storage and cannot expire. The data must fit in a QR code, so there is a size guard and pour notes are left out. A printed card cannot be corrected later.

## ADR 7: Use the visitor's own AI key

**22 October 2026, revised 24 October 2026**

- **Context.** Reading a bean bag from photos needs a paid AI model. A shared key in a static site would be public.
- **Decision.** The visitor pastes a Claude, OpenAI or Gemini key, and the browser calls that provider directly. The key stays in memory. Since 24 October a "Remember on this device" box can keep it in local storage. Default models are each provider's cheapest.
- **Trade-off.** There is no running cost and no key in the repository. The feature needs setup, and without the box ticked the key is asked for again after a reload. A popup asks for it at the moment it is needed.

## ADR 8: A service worker that does not cache

**22 October 2026**

- **Context.** Chrome offers to install a web app only if its service worker has a real `fetch` handler; an empty one is ignored.
- **Decision.** The service worker passes page loads to the network and shows a short offline notice if that fails. It caches nothing.
- **Trade-off.** The app can be installed and a new deploy is always what loads. It cannot be opened offline, which matches its need to reach the sheet.

## ADR 9: Fail a build without the Worker address

**31 October 2026**

- **Context.** A build without `VITE_AUTH_URL` produces a site that looks fine but cannot sign anyone in.
- **Decision.** The address is public, so it is committed in `.env.production`. `vite.config.ts` stops the build if it is missing.
- **Trade-off.** A broken site cannot be deployed by accident. A fork must set its own Worker address before building.

## ADR 10: Record the demo against a faked Google

**18 December 2026**

- **Context.** Screenshots of signed-in screens would otherwise need a real account and its data.
- **Decision.** `scripts/demo/fake.mjs` intercepts the Worker, Sheets and Drive requests in Playwright, and `seed.json` supplies sample coffees.
- **Trade-off.** Anyone can re-record the media without an account. The fake only covers the calls the app makes today, so it does not prove that the real APIs still behave the same way.
