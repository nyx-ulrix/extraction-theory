# Reference

## Environment

| Variable | Where | Value |
|---|---|---|
| `VITE_AUTH_URL` | `.env.production` (committed), `.env` for local overrides | Base URL of the sign-in Worker, e.g. `https://et-auth.liewjiaen.com`. Public. A build without it fails on purpose. |
| `GOOGLE_CLIENT_ID` | `auth-worker/wrangler.toml` `[vars]` | OAuth web client ID (public). |
| `ALLOWED_ORIGINS` | `auth-worker/wrangler.toml` `[vars]` | Comma-separated app origins the Worker serves and redirects back to. |
| `GOOGLE_CLIENT_SECRET` | Worker secret (`npx wrangler secret put`) | Never in the repo. |

## Sign-in Worker API

Base: `VITE_AUTH_URL`. JSON responses carry `Cache-Control: no-store`. CORS is granted only to `ALLOWED_ORIGINS`, with credentials.

| Method and path | Purpose | Responses |
|---|---|---|
| `GET /login?return=<origin>` | Start sign-in. `return` must be an allowed origin. | `302` to Google with a 10-minute state cookie; `403 {"error":"forbidden"}` for an unknown origin. |
| `GET /callback` | Google's redirect target. Exchanges the code, sets the refresh cookie. | `302 <origin>/?auth=ok`, or `?auth=cancelled` / `failed` / `expired` / `server_error`. |
| `POST /refresh` | New access token from the cookie. | `200 {"access_token","expires_in"}`; `401 {"error":"no_session"}`; `401 {"error":"invalid_grant"}` (cookie cleared); `502` on Google errors. |
| `POST /logout` | Revoke at Google, clear the cookie. | `200 {"ok":true}` |
| `OPTIONS *` | CORS preflight. | `204` allowed, `403` otherwise. |

Health check after a deploy:

```bash
curl -s -X POST -H "Origin: https://extractiontheory.liewjiaen.com" https://et-auth.liewjiaen.com/refresh
# {"error":"no_session"}
```

## Sheet schema

Columns are found by header name, so order doesn't matter and extra columns you add by hand are kept. The source of truth is `TABS` in `src/schema.ts`.

| Tab | Key columns |
|---|---|
| **Beans** | `id`, `created`, `name`, `product`, `roastery`, `origin`, `farm`, `altitude_low_m`, `altitude_high_m`, `variety`, `process`, `roast_level`, `roast_date`, `frozen`, `frozen_date`, `roaster_notes`, `finished`, `dialed`, `f_<axis>`..., `flavour` |
| **Brews** | `id`, `created`, `brew_date`, `method`, `bean_id`, `grinder_id`, `grind_setting`, `grind_clicks`, `grind_um`, `dose_g`, `water_g`, `yield_g`, `ratio`, `temp_c`, `total_s`, water chemistry (`water_gh_ppm`, `water_kh_ppm`, `water_tds_ppm`), `tds_pct`, `ey_pct`, dripper and paper, chilling (`iced`, `chill_method`, `ice_g`...), serving, `tasting_notes`, `f_<axis>`..., `flavour`, `taste_balance`, `rating`, `changed`, `notes`, `dialed_in` |
| **Phases** | `brew_id`, `kind` (`pour` or `press`), `n`, `start_s`, `water_g`, `temp_c`, `duration_s`, `agitation`, `agitation_timing`, `agitation_at_s`, `agitation_count`, `valve`, `note`, `pour_type` |
| **Gear** | `id`, `type` (`grinder`, `dripper`, `paper`), `brand`, `name`, `style`, `dial_type`, `clicks_per_number`, `numbers_per_rotation`, `um_per_step`, `zero_um` |
| **Methods** | `method`, `key`, `label`, `type` (`number`, `text`, `select`, `bool`, `time`), `unit`, `options`, `show_if`, `order`. Rows for an unknown `method` create a custom brew mode. |
| **Settings** | `key`, `value` (JSON). App preferences and migration markers. |

Methods: `espresso`, `filter`, `ice`, `coldbrew`, `moka`, `aeropress`, plus any custom ones from the Methods tab.

`flavour` cell:

```json
{
  "axes": [{ "key": "sweetness", "label": "Sweetness", "color": "#E5A396" }, { "key": "body", "label": "Body", "color": "#0A0A0A", "shared": true }],
  "layers": [{ "note": "Fresh mango", "color": "#E0B85A", "v": { "sweetness": 8, "body": 5 } }],
  "trace": { "...": "optional sip trace for the aura" }
}
```

Values are 0 to 10 in half steps. 3 to 12 axes, up to 12 layers. `shared` axes hold one value for every layer.

## Import JSON

Settings > Import. Full rules for humans and AI chats: [`src/import-guide.md`](../src/import-guide.md) (also downloadable in the app).

```json
{
  "beans": [{ "ref": "chelbesa", "name": "Chelbesa", "roastery": "Sweet Blossom", "process": "Natural", "roast_date": "2026-11-20",
              "flavour": { "layers": [{ "note": "Mango", "color": "#E0B85A", "v": { "sweetness": 8, "acidity": 5 } }] } }],
  "brews": [{ "import_key": "2026-12-03-chelbesa-filter-1", "bean_ref": "chelbesa", "method": "filter", "brew_date": "2026-12-03T08:05",
              "dose_g": 15, "water_g": 250, "temp_c": 94, "rating": 5,
              "phases": [{ "kind": "pour", "n": 1, "start_s": 0, "water_g": 45, "note": "Bloom" }] }]
}
```

- Beans match existing ones by `name` + `roastery`; `match: {name, roastery}` updates one in place.
- Every brew needs an `import_key`. Already imported keys are skipped; `"update": true` patches, `"delete": true` removes.
- Limits: 500 beans, 2000 brews per import.

## Share links (roaster QR codes)

`https://<app>/#s=<code>` where `code` = base64url of `deflate-raw(JSON)` with short keys. Carries the bean's public fields (`name`, `product`, `roastery`, `origin`, `farm`, altitude, `variety`, `process`, `roast_level`, optional `roast_date`, `roaster_notes`, optional `flavour`) and an optional recipe (method, numbers, phases, grinder and dripper **by name**). Never carried: ids, dates of your brews, `finished`/`dialed`/`frozen`, pour notes, `import_key`. The fragment is never sent to a server.

## AI bag reader

| Provider | Default model | Call |
|---|---|---|
| Claude | `claude-haiku-5-5` | `@anthropic-ai/sdk` from the browser (`dangerouslyAllowBrowser`), structured output |
| OpenAI | `gpt-5-nano` | `POST https://api.openai.com/v1/chat/completions`, JSON schema |
| Gemini | `gemini-2.5-flash-lite` | `POST https://generativelanguage.googleapis.com/v1beta/models/<model>:generateContent`, response schema |

The key is asked for in a popup the first time the bag reader needs it (then the action continues); Settings > AI changes the provider, model or key. Input: up to two photos. Output: bean fields plus flavour layers on the coffee's axes (or the roaster's printed axes).

## Browser storage

| Key | Store | Holds | Cleared |
|---|---|---|---|
| `et.theme` | local | `light` / `dark` / `system` | never |
| `et.known` | local | `1` once signed in on this device | sign out |
| `et.sheetId` | local | Spreadsheet id | sign out, other account |
| `et.cache` | local | Copy of the sheet's data (`Db`) | sign out, other account |
| `et.draft`, `et.form.bean`, `et.form.settings` | local | Unsaved edits | save, discard, sign out |
| `et.apikey.<provider>` | local | AI key, only if "Remember on this device" | sign out, other account, unticking |
| `et.export` | local | Chart export preferences | never |
| `et.view`, `et.incoming` | session | Current page, a share link opened before sign-in | tab close |

## Scripts

| Command | Does |
|---|---|
| `npm run check` | `src/calc.check.ts` (ratios, pours, grind, flavour cleaning) and `auth-worker/check.mjs` (Worker routes with a mocked Google). |
| `npm run build` | `tsc` then `vite build`. |
| `npm run deploy` | Build and `firebase deploy --only hosting`. |
| `node scripts/demo/capture.mjs` | Screenshots and video into `docs/media/` against a faked Google backend. |

## Deploy manifest

`deploy/deployer.json` describes the static build for the Deployer service (build `npm ci && npm run build`, output `dist`, health `/`). See its `notes` for the Worker origin it needs.
