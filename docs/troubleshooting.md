# Troubleshooting and FAQ

## Sign-in

**"Signed in, but this browser didn't keep the sign-in."**
The Worker's cookie was blocked. Allow cookies for the site, or use the main address (extractiontheory.liewjiaen.com). On `extraction-theory.web.app` / `firebaseapp.com` sign-in never sticks: the cookie belongs to liewjiaen.com.

**I'm asked to sign in again every hour.**
Same cause: the refresh cookie isn't reaching the Worker. Check third-party cookie settings, private browsing, or a host outside liewjiaen.com.

**"Google session expired. Sign in again." while offline.**
Expected: offline, the token can't be renewed. Your cached coffees still show; the next tap online retries.

**Sign-in returns with `?auth=expired`.**
More than 10 minutes passed on Google's page, or the sign-in started in another tab. Start again.

**Sign-in shows a 403 / "forbidden" on a new host.**
The origin isn't in the Worker's `ALLOWED_ORIGINS`. Add it in `auth-worker/wrangler.toml` and redeploy the Worker.

**`VITE_AUTH_URL is not set` (in the app or at build).**
Local dev: copy `.env.example` to `.env`. Builds read `.env.production`, which is committed.

**Refresh tokens die after 7 days.**
The OAuth consent screen is in *Testing*. It must stay *In production*.

## Data

**Where is my data?**
A Google Sheet called *Extraction Theory* in your Drive. You can rename or move it; the app still finds it.

**Can I edit the sheet by hand?**
Yes. Columns are matched by header name, so adding columns or reordering is fine. Don't rename the app's headers.

**Two sheets appeared.**
Two tabs signing up a brand-new account at the same moment can create two. The app uses the oldest; delete the other.

**Signed in with a different Google account on the same device.**
The cached copy, drafts and AI keys of the previous account are cleared automatically.

**Import says "Brew N has no import_key."**
Every brew needs a unique `import_key`, so re-imports don't duplicate. Add one and retry.

## AI

**Is there a built-in key?**
No. Bring your own Claude, OpenAI or Gemini key in Settings > AI. Nothing falls back to an owner key.

**My key disappeared after a reload.**
By design, unless "Remember on this device" is ticked. The next *Add photo* asks for it again in a popup. Sign-out clears remembered keys too.

**"Claude model ... was not found."**
The model name in Settings > AI is wrong or retired. Clear it to use the default.

## QR codes

**The in-app scanner button does nothing / isn't there.**
It needs `BarcodeDetector` (Chrome on Android). Elsewhere use the phone camera, or paste the link.

**My pour notes aren't in the shared recipe.**
Deliberately left out: they're the brewer's own.

## Development

**Port 5180 in use.** The dev server uses a fixed port (`strictPort`). Stop the other process; the Worker's dev env trusts only that port.

**`npm run check` fails.** It runs `src/calc.check.ts` with Node's built-in TypeScript stripping; use Node 22.18+ (or 23.6+).

**Demo capture hangs.** The dev server must be running with `VITE_AUTH_URL=https://et-auth.liewjiaen.com` (the fake intercepts that host), and Chrome (or `PW_CHANNEL=msedge`) must be installed.
