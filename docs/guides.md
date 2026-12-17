# Guides

Tutorials first (learn by doing), then how-tos for specific jobs.

## Tutorial: your first coffee and brew

1. Open https://extractiontheory.liewjiaen.com and tap **Sign in with Google**. Google asks for access to "files this app creates" only (`drive.file`). The app creates a sheet named *Extraction Theory* in your Drive.
2. **Home > Add bean.** Type the name and roastery; everything else is optional. Under the flavour chart, type the roaster's notes (`mango, strawberry, peach`): each note becomes its own coloured layer. Drag the points to shape each note, or leave them.
3. **Brew.** Pick a method (say *Filter*). The coffee you just added is preselected. Open **Recipe**: enter dose and water; the ratio follows. Pick a pour preset like `4:6 Kasuya`, or type your own pattern.
4. Brew. Then open **Rating and what changed**: rate 1 to 5, mark *sour*, *balanced* or *bitter*, and write what you'd change next time.
5. **Log brew.** It's a row in your sheet now. Open the coffee in **Library** to see its history.

![Brew form](media/07-brew-form.png)

## Tutorial: dialing in a new bag

The loop the app is built for: one change per brew, written down.

1. Log the first brew with your usual recipe.
2. If it's sour, grind finer or brew longer; bitter, coarser or shorter. The hint under the rating says the same.
3. Next brew: pick the same coffee and method. The form **prefills from your last brew** of that pair (minus notes and rating). Change one thing and write it in *What changed*.
4. When a cup is right, tick **Dialed in**. The coffee's page shows "Dialed in for" per method, and the brew becomes the default recipe for its QR card.

## How to: switch brew-form modes

Settings > Brew form.

- *I have a life*: essentials only, with starting numbers.
- *I'm a snob*: tick exactly which variables you log per method.
- *Pretentious*: everything, microns only, water GH and KH required. Unticking anything steps you down and locks Pretentious for 24 hours.

## How to: make a roaster QR card

1. Open a coffee in **Library** and tap the **QR** button.
2. Choose the recommended recipe (dialed-in brews first, or a saved recipe) and whether the chart and roast date go in.
3. **Download PNG** to print (at least the width the page states), or **Share**.

Anyone scanning it with a phone camera lands on the app with the coffee and recipe previewed, and can add both to their own sheet. The data is in the link's `#fragment`, never uploaded.

![QR card](media/10-qr-card.png)

## How to: fill a bean from bag photos with AI

1. **Add bean > Add photo** (in "Auto-fill from the bag").
2. No key yet? A popup asks for one right there: pick Claude, OpenAI or Gemini, paste **your own** API key (the popup links to the provider's key page) and press Enter. Leave "Remember on this device" off to keep it only in the open tab. The photo picker opens straight after.
3. Add up to two photos (front and back) and tap **Fill details**. The form fills in, flavour chart included. Check and drag anything you disagree with, then save.

To change provider or model for good, or to clear a key, use Settings > **AI**.

![AI key popup](media/13-ai-key-popup.png)

The key goes only to the provider you picked. Sign-out wipes it.

## How to: bulk import old notes

1. Settings > **Import > Import guide (.md)**.
2. Give the guide plus photos of your bags or your notebook to any AI chat; it writes JSON in the format the guide describes.
3. Paste it (or **Choose file**) and tap **Import into my sheet**. Re-running the same JSON is safe: brews are matched by `import_key`.

Format details: [reference.md#import-json](reference.md#import-json).

## How to: run it locally

```bash
npm install
cp .env.example .env
npm run dev            # http://localhost:5180 (fixed port; 5173 is taken by another local app)
npm run check          # maths and Worker self-checks
npx tsc --noEmit -p .  # types
```

### Run the sign-in Worker locally

Real Google sign-in from localhost needs your own OAuth client secret.

```bash
cd auth-worker
echo GOOGLE_CLIENT_SECRET=... > .dev.vars      # gitignored
npx wrangler dev --env dev                       # http://localhost:8787
```

Then set `VITE_AUTH_URL=http://localhost:8787` in `.env`, and add `http://localhost:8787/callback` as a redirect URI on the OAuth client. The `dev` env only trusts `http://localhost:5180` and is never deployed.

### Look at signed-in screens without an account

`scripts/demo/fake.mjs` fakes the Worker, Sheets and Drive inside Playwright, and `scripts/demo/seed.json` is sample data. See [Re-record the demo](#how-to-re-record-the-screenshots-and-demo-video).

## How to: deploy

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

## How to: re-record the screenshots and demo video

```bash
npm i --no-save playwright
VITE_AUTH_URL=https://et-auth.liewjiaen.com npm run dev     # leave running
node scripts/demo/capture.mjs                                # uses installed Chrome; PW_CHANNEL=msedge for Edge
ffmpeg -i docs/media/raw/*.webm -c:v libx264 -pix_fmt yuv420p -crf 26 -preset slow -movflags +faststart docs/media/demo.mp4
ffmpeg -ss 11.5 -t 14 -i docs/media/demo.mp4 -vf "fps=8,scale=800:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=96[p];[b][p]paletteuse=dither=bayer" docs/media/demo.gif
```

The script signs in through the fake, imports `seed.json`, then walks Home, Library, a coffee page (spider, aura, blob), the QR card, logs a filter brew and switches to dark theme.
