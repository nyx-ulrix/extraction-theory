# Development guide

How to run, check and deploy Extraction Theory. To use the app, see the [guides](guides.md).

## Set up

You need Node.js 22.18 or later: `npm run check` runs a TypeScript file directly.

```bash
git clone https://github.com/nyx-ulrix/extraction-theory
cd extraction-theory
npm install
cp .env.example .env
npm run dev            # http://localhost:5180 (fixed port)
```

The Worker in `.env.example` is the live one, and it refuses requests from localhost. For real sign-in, run your own as below.

### Run the sign-in Worker locally

Real Google sign-in from localhost needs your own OAuth client secret.

```bash
cd auth-worker
echo GOOGLE_CLIENT_SECRET=... > .dev.vars      # gitignored
npx wrangler dev --env dev                       # http://localhost:8787
```

Then set `VITE_AUTH_URL=http://localhost:8787` in `.env`, and add `http://localhost:8787/callback` as a redirect URI on the OAuth client. The `dev` env only trusts `http://localhost:5180` and is never deployed.

### See signed-in screens without an account

- **Demo mode:** open `http://localhost:5180/?demo`. See [Demo mode](#demo-mode).
- **Playwright:** `scripts/demo/fake.mjs` fakes the Worker, Sheets and Drive, and `scripts/demo/seed.json` is sample data. See [Re-record the screenshots and demo video](#re-record-the-screenshots-and-demo-video).
- **By hand:** in the dev server, set `et.known=1` and a fake `et.cache` (`{id, headers, beans, gear, fields, brews, phases, settings}`) in local storage, then reload.

## Demo mode

`?demo` in the address (or **Try the demo** on the sign-in screen) runs the app on made-up data, without an account.

- `src/demo.ts` decides once per page load. In the demo its `local` and `session` storage wrappers use `demo.` keys in this tab's session storage, so the demo never reads or writes a signed-in user's copy, drafts or keys. Use them instead of `localStorage` and `sessionStorage` for anything new. Only the theme choice is shared.
- `demoDb()` in `src/store.ts` runs `scripts/demo/seed.json` through the normal import and moves its dates so the last brew was yesterday. The file is loaded only in the demo.
- Sheet writes do nothing. The app's own copy of the data is the demo's store, so edits survive a reload. Loading the site without `?demo` in the same tab, or closing the tab, discards them.
- Simulated: the library and the Google Sheet. Off: Google sign-in, sync and AI bag reading. Calls to the sign-in Worker, Google and the AI providers throw in the demo.

## Checks

| Command | What it does |
|---|---|
| `npm run check` | `src/calc.check.ts` (ratios, pours, grind, flavour cleaning) and `auth-worker/check.mjs` (Worker routes with Google mocked) |
| `npx tsc --noEmit -p .` | Type check |
| `npm run build` | Type check and production build into `dist/` |

Run all three before a deploy. There are no component tests.

## Where to make a change

| Change | Start in |
|---|---|
| A new brew field | `src/schema.ts` (`TABS` and the form layout). The column is added to users' sheets on the next save |
| A calculation | `src/calc.ts`, with an assertion in `src/calc.check.ts` |
| A change to data already in users' sheets | A one-off migration in `src/store.ts`, guarded by a Settings row like `fields_v2` |
| What a share link carries | `src/share.ts`. Decoded data is untrusted: cap lengths and whitelist fields |
| A sign-in route | `auth-worker/index.js`, with a check in `auth-worker/check.mjs` |
| A new outside service | Also add it to `connect-src` in `firebase.json`, or the browser will block it |

Visual rules are in [style.md](../style.md).

## Deploy

### Site (Firebase Hosting)

```bash
npm run deploy     # npm run build && firebase deploy --only hosting
```

### Sign-in Worker (Cloudflare)

```bash
cd auth-worker
npx wrangler deploy                            # vars and route in wrangler.toml
npx wrangler secret put GOOGLE_CLIENT_SECRET   # once
```

When a change touches both, deploy the Worker first: a site build expects the Worker routes it calls.

### Another host (Deployer, any static host)

`deploy/deployer.json` holds the build: `npm ci && npm run build`, serve `dist/`. Before it can sign anyone in:

1. Add the new origin to `ALLOWED_ORIGINS` in `auth-worker/wrangler.toml` and `npx wrangler deploy`.
2. Prefer a hostname under `liewjiaen.com`: the refresh cookie is partitioned by top-level site, so on another domain sign-in works but doesn't persist past the hour.
3. The OAuth client needs no change (its only redirect URI is the Worker's `/callback`).

After deploying the Worker, run the [health check](reference.md#sign-in-worker-api).

## Re-record the screenshots and demo video

```bash
npm i --no-save playwright
VITE_AUTH_URL=https://et-auth.liewjiaen.com npm run dev     # leave running
node scripts/demo/capture.mjs                                # uses installed Chrome; PW_CHANNEL=msedge for Edge
ffmpeg -i docs/media/raw/*.webm -c:v libx264 -pix_fmt yuv420p -crf 26 -preset slow -movflags +faststart docs/media/demo.mp4
ffmpeg -ss 11.5 -t 14 -i docs/media/demo.mp4 -vf "fps=8,scale=800:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=96[p];[b][p]paletteuse=dither=bayer" docs/media/demo.gif
```

The script signs in through the fake, imports `seed.json`, then walks Home, Library, a coffee page (spider, aura, blob), the QR card, logs a filter brew and switches to dark theme.
