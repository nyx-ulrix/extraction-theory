# Extraction Theory

Log every coffee brew and dial in faster. Espresso, filter, ice brew, cold brew, moka pot and Aeropress, with pour phases, chilling, grind settings, a draggable risograph flavour chart and a brew timeline. Your data lives in **your own Google Sheet**: there is no app database.

**Live:** https://extractiontheory.liewjiaen.com · **Repo:** https://github.com/nyx-ulrix/extraction-theory · MIT

![Extraction Theory demo: library, a coffee's flavour chart switching between spider, aura and blob views, brew history and the roaster QR card](docs/media/demo.gif)

Full walkthrough (43 s): [docs/media/demo.mp4](docs/media/demo.mp4)

## Skills demonstrated

- **Languages / frameworks:** TypeScript, React 19 (hooks, context), Vite 8, plain CSS design tokens, SVG and Canvas drawing, a Cloudflare Worker (JavaScript), service worker / PWA.
- **Techniques:** serverless "bring your own storage" architecture on the Google Sheets and Drive APIs; OAuth 2.0 code flow with a refresh token kept in an HttpOnly, partitioned cookie by a tiny Worker; schema-by-header-name sheet storage with in-place migrations; interactive draggable charts (pointer and keyboard); data compression into URL fragments for backend-free QR sharing; structured-JSON LLM calls to Claude, OpenAI and Gemini with the visitor's own key; input hardening for untrusted import and share data; self-check scripts and Playwright capture with a faked Google backend.

## Features

| Area | What it does |
|---|---|
| **Brew form** | Six methods. Ratio solver (any two of dose, liquid, ratio set the third), pour splitter (`4:6`, `1:2:3:3`, presets), pour phases with agitation, valve and press steps, chilling for ice brews, grind in clicks, rotations or microns. Prefills from your last brew of that bean and method. Drafts survive reloads. |
| **Three modes** | *I have a life* (default) shows only essentials with starting numbers and hints. *I'm a snob* lets you tick which variables to log (TDS and extraction yield, water GH/KH, puck prep, pressures...). *Pretentious* logs everything, microns only, water makeup required; untick anything and it locks for 24 hours. |
| **Flavour charts** | Every tasting note is its own see-through layer on a risograph spider chart; drag points to shape it. Three views: spider, blob and aura (glowing rings bent by a sip trace). Tap a legend note to see it alone. Export as PNG. Custom axes (3 to 12) per coffee. |
| **Brew timeline** | Water level, running total, agitation, presses, chilling and events on one time axis. |
| **Library and history** | Cards or list, filter by roaster, origin, process; every brew of a coffee with its numbers and rating; "dialed in for" badges per method. |
| **Roaster QR codes** | A printable card with a QR holding the coffee, its chart and a recommended recipe. Everything rides in the link's `#fragment`, so nothing is uploaded. Scanning adds it to the scanner's own sheet. |
| **AI bag reader (optional)** | Fill a new bean from up to two bag photos with *your own* Claude, OpenAI or Gemini key. It reads the label and charts the notes. With no key yet, tapping *Add photo* opens a key popup right there and then carries on to the photo picker. |
| **Bulk import** | Paste JSON (or have any AI chat write it from photos using the downloadable import guide). Re-imports are idempotent via `import_key`. |
| **Installable** | PWA with an install button; light and dark themes; keyboard and touch throughout. |

## Screens

| | |
|---|---|
| ![Sign-in](docs/media/01-sign-in.png) Sign-in | ![Home](docs/media/02-home.png) Home: coffees as flavour cards |
| ![Coffee page, spider](docs/media/04-coffee-spider.png) A coffee's spider chart | ![Coffee page, aura](docs/media/05-coffee-aura.png) The same coffee as an aura |
| ![Brew history](docs/media/06-coffee-brews.png) Brew history for a coffee | ![Brew form](docs/media/07-brew-form.png) Brew form with the water timeline |
| ![QR card](docs/media/10-qr-card.png) Roaster QR card | ![Import](docs/media/08-import.png) Bulk import |
| ![Settings](docs/media/09-settings.png) Settings | ![Dark theme](docs/media/12-dark.png) Dark theme |
| ![AI key popup](docs/media/13-ai-key-popup.png) Key popup when a bag read needs one | |

## Architecture

```mermaid
flowchart LR
  subgraph Browser["Visitor's browser"]
    App["React app (Vite build, static)"]
    LS[("localStorage: theme, sheet id,<br/>sheet copy, drafts, opt-in AI keys")]
    App <--> LS
  end
  Host["Static host<br/>(Firebase Hosting / Deployer)"] -- "HTML, JS, CSS" --> App
  App -- "/login redirect, POST /refresh, /logout" --> Worker["auth-worker<br/>(Cloudflare Worker)<br/>refresh token in HttpOnly cookie"]
  Worker -- "code / refresh token exchange" --> Google["Google OAuth"]
  App -- "Bearer access token (drive.file)" --> Sheets["Google Sheets API v4"]
  App -- "find the app's sheet" --> Drive["Google Drive API v3"]
  Sheets --> Sheet[("Visitor's own sheet:<br/>Beans, Brews, Phases,<br/>Gear, Methods, Settings")]
  App -. "visitor's own key, optional" .-> AI["Claude / OpenAI / Gemini"]
  QR["QR code / link #s=..."] -. "decoded in the page, never uploaded" .-> App
```

The only server piece is the sign-in Worker, and it never sees sheet data. More in [docs/architecture.md](docs/architecture.md).

## Tech stack

React 19 · TypeScript 7 · Vite 8 · Phosphor icons · Space Mono · `uqr` (QR encoding) · `@anthropic-ai/sdk` · Google Sheets API v4 and Drive API v3 · Cloudflare Workers · Firebase Hosting · service worker (install prompt, offline notice).

## Run locally

```bash
npm install
cp .env.example .env          # VITE_AUTH_URL: the sign-in Worker
npm run dev                   # http://localhost:5180
```

Real Google sign-in from localhost needs a local Worker (`npx wrangler dev --env dev` in `auth-worker/`) and the client secret; see [docs/guides.md](docs/guides.md#run-the-sign-in-worker-locally). To just look at the signed-in screens, use the faked backend in [scripts/demo](scripts/demo) (no account needed).

| Command | What it does |
|---|---|
| `npm run dev` | Dev server on port 5180 |
| `npm run check` | Brew maths and sign-in Worker self-checks |
| `npx tsc --noEmit -p .` | Type check |
| `npm run build` | Production build into `dist/` (fails if `VITE_AUTH_URL` is unset) |
| `npm run deploy` | Build and deploy to Firebase Hosting |
| `node scripts/demo/capture.mjs` | Re-record the screenshots and demo video in `docs/media/` |

## Your data and keys

- **Data:** your own Google Sheet, created on first sign-in. Scope `drive.file`, so the app can see only the sheet it made. Columns are matched by header name, so you can add or reorder columns by hand.
- **Sign-in:** the access token lives only in the open page; the refresh token is in the Worker's HttpOnly cookie. Nothing that can sign you in is stored in the page.
- **AI keys:** bring your own, asked for in a popup the first time you use the bag reader (change or clear it in Settings > AI). Kept in the open page only, unless you tick "Remember on this device" (then this browser's storage). Sent only to that provider. Sign-out clears them. There is no owner key.

## Documentation

- [docs/architecture.md](docs/architecture.md): components, data flow, sign-in sequence, storage model.
- [docs/reference.md](docs/reference.md): sheet schema, Worker API, import JSON, share-link format, local storage keys, environment.
- [docs/guides.md](docs/guides.md): tutorials and how-tos (first brew, dialing in, QR cards, AI bag reader, import, deploying, re-recording the demo).
- [docs/troubleshooting.md](docs/troubleshooting.md): FAQ and fixes.
- [plan.md](plan.md) full spec · [style.md](style.md) design rules · [HANDOVER.md](HANDOVER.md) where things stand.

## License

MIT, by [Jia En](https://liewjiaen.com).
