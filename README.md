# Extraction Theory

**A coffee brew log and dial-in tracker that keeps your data in your own Google Sheet.**

[**Live demo**](https://extractiontheory.liewjiaen.com/?demo) · [Live app](https://extractiontheory.liewjiaen.com) · [Guides](docs/guides.md) · [Architecture](docs/architecture.md) · [Decisions](docs/decisions.md) · [Reference](docs/reference.md) · [Development](docs/development.md) · [Troubleshooting](docs/troubleshooting.md)

![TypeScript](https://img.shields.io/badge/TypeScript-7-3178C6?logo=typescript&logoColor=white)
![React](https://img.shields.io/badge/React-19-149ECA?logo=react&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-8-646CFF?logo=vite&logoColor=white)
![Google Sheets API](https://img.shields.io/badge/Google%20Sheets-API%20v4-34A853?logo=googlesheets&logoColor=white)
![Cloudflare Workers](https://img.shields.io/badge/Cloudflare-Workers-F38020?logo=cloudflare&logoColor=white)
![Firebase Hosting](https://img.shields.io/badge/Firebase-Hosting-DD2C00?logo=firebase&logoColor=white)
![Licence: MIT](https://img.shields.io/badge/Licence-MIT-blue)

Extraction Theory is for people who brew coffee at home and want each cup to improve on the last. Notes about grind, water and taste are easy to lose and hard to compare. The app logs every brew in a structured form, starts the next one from the last recipe, and draws taste as a chart. Everything is stored in a spreadsheet in the user's own Google Drive, so there is no app database and the data stays theirs.

![Extraction Theory demo: library, a coffee's flavour chart switching between spider, aura and blob views, brew history and the roaster QR card](docs/media/demo.gif)

Full walkthrough (43 s): [docs/media/demo.mp4](docs/media/demo.mp4)

## Contents

- [Features](#features)
- [Screens](#screens)
- [Skills demonstrated](#skills-demonstrated)
- [System diagram](#system-diagram)
- [Data flow](#data-flow)
- [Engineering trade-offs](#engineering-trade-offs)
- [Tech stack](#tech-stack)
- [Quickstart](#quickstart)
- [Configuration](#configuration)
- [Testing](#testing)
- [Deployment](#deployment)
- [Your data and keys](#your-data-and-keys)
- [Limitations](#limitations)
- [Project structure](#project-structure)
- [Documentation](#documentation)
- [Licence](#licence)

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

## Skills demonstrated

| Skill | Where to look |
|---|---|
| OAuth 2.0 code flow with a refresh token the page never sees | [`auth-worker/index.js`](auth-worker/index.js), [`src/google.ts`](src/google.ts) |
| A spreadsheet as a database: columns matched by header name, batched writes, one-off migrations | [`src/sheets.ts`](src/sheets.ts), [`src/store.ts`](src/store.ts) |
| Domain maths kept as pure functions with self-checks | [`src/calc.ts`](src/calc.ts), [`src/calc.check.ts`](src/calc.check.ts) |
| Interactive SVG charts, draggable by pointer and keyboard | [`src/components/Radar.tsx`](src/components/Radar.tsx), [`src/components/Aura.tsx`](src/components/Aura.tsx) |
| Sharing without a backend: compressed data in a URL fragment and QR code | [`src/share.ts`](src/share.ts), [`src/components/qr.ts`](src/components/qr.ts) |
| Structured JSON from three AI providers with the visitor's own key | [`src/ai.ts`](src/ai.ts) |
| Hardening untrusted input: length caps, field whitelists, formula defusing, a strict CSP | [`src/share.ts`](src/share.ts), `defuse()` in [`src/calc.ts`](src/calc.ts), [`firebase.json`](firebase.json) |
| Browser automation against a faked Google backend | [`scripts/demo`](scripts/demo) |

## System diagram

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

## Data flow

1. **Sign in.** The page redirects to the Worker, which sends the browser to Google. The Worker keeps the refresh token in an HttpOnly cookie and gives the page access tokens that last an hour.
2. **Load.** On a known device the cached copy of the sheet is shown first. The app then finds the sheet (or creates it), reads all six tabs in one request and updates the cache.
3. **Log a brew.** The form is prefilled from the last brew of the same coffee and method. Edits are saved as a draft in the browser until the brew is logged.
4. **Save.** The brew goes to the `Brews` tab and each pour or press to `Phases`. Writes are matched to columns by header name.
5. **Share.** A coffee and recipe are compressed into the link after `#s=`. The receiving page decodes them locally, and they reach the other person's sheet only if they choose to add them.

The sign-in sequence and start-up order are drawn in [docs/architecture.md](docs/architecture.md#sign-in-sequence).

## Engineering trade-offs

| Choice | Benefit | Cost |
|---|---|---|
| The user's Google Sheet as the only store | Users own and can edit their data; nothing to host or secure | Every read and write depends on Google and a connection |
| A small Worker for sign-in | Sessions outlast Google's one-hour browser token | One more piece to deploy, and it holds the OAuth client secret |
| Full-page redirect, not a popup | Sign-in completes on Android | The app reloads, so unsaved forms must be kept as drafts |
| Access token in memory only | Nothing that can sign someone in is stored in the page | Each reload needs a call to the Worker |
| Share data in the URL fragment | No upload, no backend, links do not expire | The QR code gets denser as the recipe grows, so size is capped |
| Bring-your-own AI key | No shared key to leak or pay for | The feature needs setup, and by default the key is forgotten on reload |
| Service worker without caching | A new deploy is always what loads | No offline use |

The context behind each choice is in the [architecture decision records](docs/decisions.md).

## Tech stack

| Layer | Tools |
|---|---|
| App | React 19, TypeScript 7, Vite 8, plain CSS design tokens, SVG and Canvas charts |
| Libraries | Phosphor icons, Space Mono, `uqr` (QR encoding), `@anthropic-ai/sdk` |
| Data | Google Sheets API v4, Google Drive API v3 (scope `drive.file`) |
| Sign-in | Cloudflare Worker (JavaScript), Google OAuth 2.0 |
| Hosting | Firebase Hosting; installable as a PWA |
| Checks | Node assertion scripts, TypeScript, Playwright for the demo recording |

## Quickstart

| Prerequisite | Version |
|---|---|
| Node.js | 22.18 or later (`npm run check` runs a TypeScript file directly) |
| Google account | Only for real sign-in |

```bash
git clone https://github.com/nyx-ulrix/extraction-theory
cd extraction-theory
npm install
cp .env.example .env          # VITE_AUTH_URL: the sign-in Worker
npm run dev                   # http://localhost:5180
```

Real Google sign-in from localhost needs a [local Worker](docs/development.md#run-the-sign-in-worker-locally) and the OAuth client secret. To see the signed-in screens without an account, use the [faked backend](docs/development.md#see-signed-in-screens-without-an-account).

## Configuration

| Name | Where | Purpose |
|---|---|---|
| `VITE_AUTH_URL` | `.env` locally, `.env.production` (committed) for builds | Address of the sign-in Worker. Public. A build without it fails on purpose |
| `GOOGLE_CLIENT_ID` | `auth-worker/wrangler.toml` | OAuth client ID. Public |
| `ALLOWED_ORIGINS` | `auth-worker/wrangler.toml` | Sites the Worker answers and redirects back to |
| `GOOGLE_CLIENT_SECRET` | Worker secret; `auth-worker/.dev.vars` locally (git-ignored) | Exchanges codes and refresh tokens. Never in the repository |

## Testing

| Command | What it checks |
|---|---|
| `npm run check` | Brew maths, input cleaning, and the Worker's routes with Google mocked |
| `npx tsc --noEmit -p .` | Types |
| `npm run build` | Types and a production build |
| `node scripts/demo/capture.mjs` | Walks the main screens in Chrome with Google faked, and re-records the screenshots |

There are no component tests.

## Deployment

The site is static files on Firebase Hosting (`npm run deploy`). The Worker is deployed separately with Wrangler. When a change touches both, the Worker goes first. Steps, and what another host needs, are in the [development guide](docs/development.md#deploy).

## Your data and keys

- **Data:** your own Google Sheet, created on first sign-in. Scope `drive.file`, so the app can see only the sheet it made. Columns are matched by header name, so you can add or reorder columns by hand.
- **Sign-in:** the access token lives only in the open page; the refresh token is in the Worker's HttpOnly cookie. Nothing that can sign you in is stored in the page.
- **AI keys:** bring your own, asked for in a popup the first time you use the bag reader (change or clear it in Settings > AI). Kept in the open page only, unless you tick "Remember on this device" (then this browser's storage). Sent only to that provider. Sign-out clears them. There is no owner key.

## Limitations

- The app needs a connection. The cached copy can be read while offline, but nothing can be saved.
- Two tabs setting up a new account at the same moment can create two sheets. The app uses the oldest.
- Sign-in lasts only on `liewjiaen.com` addresses, because the cookie is partitioned by site.
- The in-app QR scanner needs `BarcodeDetector` (Chrome on Android). Elsewhere, the phone's camera opens the link.
- Grind sizes in microns are nominal burr travel, not particle size.
- A first sign-up on a real Android phone and the iPhone home-screen app are still listed as untested in [HANDOVER.md](HANDOVER.md#open-items).

## Project structure

```text
src/
  App.tsx               shell, navigation, sign-in state
  google.ts sheets.ts store.ts   tokens, sheet access, data model and migrations
  calc.ts brew.ts schema.ts      maths, drafts and recipes, columns and form layout
  ai.ts share.ts        bag reader, share links
  components/           charts, timeline, form parts
  views/                Home, Brew, Beans (Library), History, Settings, Share
auth-worker/            Cloudflare Worker for sign-in, with its own check
public/                 service worker, icons, privacy and terms pages
scripts/demo/           Playwright capture, faked Google backend, sample data
deploy/                 manifest for the self-hosted Deployer
docs/                   documentation and media
```

## Documentation

| Document | What it covers |
|---|---|
| [Architecture](docs/architecture.md) | Components, sign-in sequence, start-up, storage model, security |
| [Decisions](docs/decisions.md) | Why the main choices were made and what they cost |
| [Reference](docs/reference.md) | Sheet schema, Worker API, import JSON, share links, browser storage |
| [Guides](docs/guides.md) | First brew, dialling in, QR cards, bag reader, import |
| [Development](docs/development.md) | Local setup, Worker, checks, deployment, demo recording |
| [Troubleshooting](docs/troubleshooting.md) | FAQ and fixes |
| [plan.md](plan.md) · [style.md](style.md) · [HANDOVER.md](HANDOVER.md) | Full specification, design rules, current state and open items |

## Licence

[MIT](LICENSE), by [Jia En](https://liewjiaen.com).
