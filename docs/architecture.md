# Architecture

Extraction Theory is a static single-page app. Every visitor's data lives in a Google Sheet in their own Drive; the browser reads and writes it directly. The only server code is a ~130-line Cloudflare Worker that keeps people signed in past Google's one-hour browser token.

## Components

```mermaid
flowchart TB
  subgraph Static["Static site (dist/)"]
    main["main.tsx / App.tsx<br/>shell, nav, sign-in state, cache"]
    views["views/<br/>Home · Brew · Beans (Library) · History · Settings · Share"]
    comps["components/<br/>Radar · Fingerprint (blob) · Aura · SipTrace · Timeline · Shelf · brew/*"]
    logic["calc.ts · brew.ts · schema.ts<br/>maths, form layout, columns"]
    data["store.ts · sheets.ts · google.ts<br/>sheet I/O, migrations, tokens"]
    extra["ai.ts · share.ts · components/qr.ts<br/>AI bag reader, QR links"]
    sw["public/sw.js · theme.js<br/>install prompt, offline notice, theme before paint"]
  end
  main --> views --> comps
  views --> logic
  views --> data
  views --> extra
  data -->|fetch| G["Google Sheets v4 / Drive v3"]
  data -->|fetch, credentials: include| W["auth-worker (Cloudflare)"]
  extra -->|fetch, visitor key| P["Claude / OpenAI / Gemini"]
```

| Module | Role |
|---|---|
| `src/App.tsx` | App shell: sign-in phases (`out`, `loading`, `in`, `error`), navigation (Esc goes back), local copy of the sheet (`et.cache`), toasts, leave-with-unsaved-changes guard, incoming share links. |
| `src/google.ts` | Sign-in redirect, access token in memory only, `/refresh` through the Worker, `api()` wrapper that renews once on 401. |
| `src/sheets.ts` | Find or create the sheet, header row setup, `loadAll`, `append`, `upsertMany`, `deleteRows`. Writes are `RAW`, columns matched by header name, missing columns appended. |
| `src/store.ts` | `Db` model, record conversion, one-off migrations guarded by Settings rows (e.g. `fields_v2`), bulk import. |
| `src/schema.ts` | Column lists (`TABS`), built-in methods, default gear, default settings, brew-form layout per mode. |
| `src/calc.ts` | Ratios, pour splitting, grind conversions (clicks / rotations / microns), flavour axes and layers, cleaning untrusted input. `calc.check.ts` asserts it. |
| `src/brew.ts` | Brew drafts, prefill from your last brew of the same bean and method, recipes. |
| `src/ai.ts` | Bag-photo reader with the visitor's own key; structured JSON from Claude, OpenAI or Gemini. |
| `src/share.ts` | Coffee + recipe into a `#s=` link (deflate-raw, base64url); decode with length caps and field whitelists. |
| `auth-worker/index.js` | `/login`, `/callback`, `/refresh`, `/logout`. `check.mjs` asserts it. |

## Sign-in sequence

A full-page redirect, not a popup: on Android the popup's tab can outlive the app's, and the sign-in was lost.

```mermaid
sequenceDiagram
  participant A as App (browser)
  participant W as auth-worker
  participant G as Google
  A->>W: GET /login?return=<app origin>
  W-->>A: 302 to Google + one-time state cookie (SameSite=Lax)
  A->>G: consent (scope drive.file, access_type=offline)
  G-->>W: GET /callback?code&state
  W->>G: exchange code (client secret is a Worker secret)
  G-->>W: refresh_token (+ access_token)
  Note over W: no refresh_token (approved before on another device)?<br/>ask once more with prompt=consent
  W-->>A: 302 <app>/?auth=ok + et_rt cookie (HttpOnly, Secure, SameSite=None, Partitioned)
  A->>W: POST /refresh (credentials: include, Origin checked)
  W->>G: refresh_token grant
  W-->>A: { access_token, expires_in }
  A->>G: Sheets / Drive calls with Bearer token
```

Every `/refresh` pushes the cookie's 180-day expiry out again. `/logout` revokes the token at Google and clears the cookie. A forged or replayed `/callback` (missing or mismatched state) just sends the browser back with `?auth=expired`.

## Data flow on start

1. Signed in before on this device (`et.known`)? Render the cached copy (`et.cache`) at once.
2. Get an access token (`/refresh`), find the sheet (cached id checked against Drive, else the oldest spreadsheet the app can see), load all six tabs in one `batchGet`.
3. Run pending migrations, update the cache. Nothing on screen changes unless the sheet did.

If the token can't be renewed (offline, Worker down), the cached copy stays usable for reading, and the next tap tries again.

## Storage model

- One spreadsheet named "Extraction Theory" per Google account, tabs `Beans`, `Brews`, `Phases`, `Gear`, `Methods`, `Settings` (columns in [reference.md](reference.md#sheet-schema)).
- Dates are Sheets serial numbers in date-formatted columns. Flavour charts are a JSON cell `flavour` (`{axes, layers, trace?}`) plus `f_<axis>` numbers so the sheet itself can chart them.
- `RAW` writes everywhere, and imported text that looks like a formula (`=...(`, `+SUM(` and the like) is prefixed with `'` (`defuse` in `calc.ts`), so nothing becomes a formula even if the sheet is later exported or re-entered by hand.

The reasons behind the storage and sign-in design are in the [architecture decision records](decisions.md).

## Security notes

- The bundle holds no secrets. `VITE_AUTH_URL` and the OAuth client ID are public by design; the client secret exists only as a Worker secret.
- The Worker only answers origins in `ALLOWED_ORIGINS` and only redirects back to them.
- Share links and imports are untrusted: lengths capped, fields whitelisted, flavour data re-cleaned (`cleanAxes`, `cleanLayers`, `cleanTrace`).
- AI keys are never written to the sheet; they leave the browser only in requests to the chosen provider.
- Firebase serves a strict CSP (`firebase.json`): scripts from self only, `connect-src` limited to the Worker, Google APIs and the three AI providers, `frame-ancestors 'none'`.
