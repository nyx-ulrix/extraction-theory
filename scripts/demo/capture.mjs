import { chromium } from "playwright";
import { installFake } from "./fake.mjs";
// Records docs/media: screenshots of every main screen and demo.webm (convert with ffmpeg, see docs/guides.md).
// Needs the dev server on :5180 with VITE_AUTH_URL=https://et-auth.liewjiaen.com, and `npm i --no-save playwright`.
// Google sign-in, Sheets and Drive are faked by fake.mjs, so no account is used.
import { fileURLToPath } from "node:url";
const here = (f) => fileURLToPath(new URL(f, import.meta.url));
const out = here("../../docs/media");
const W = 1280, H = 800;
const b = await chromium.launch({ channel: process.env.PW_CHANNEL ?? "chrome" });
const ctx = await b.newContext({ viewport: { width: W, height: H }, recordVideo: { dir: here("../../docs/media/raw"), size: { width: W, height: H } } });
await installFake(ctx);
const p = await ctx.newPage(); p.setDefaultTimeout(4000);
p.on("pageerror", (e) => console.log("pageerror:", e.message));
const shot = (n) => p.screenshot({ path: `${out}/${n}.png` });
const nav = async (n) => { await p.getByRole("button", { name: n }).first().click(); await p.waitForTimeout(1200); };
const glide = async (dy, steps = 6) => { for (let i = 0; i < steps; i++) { await p.mouse.wheel(0, dy / steps); await p.waitForTimeout(120); } await p.waitForTimeout(700); };

await p.goto("http://localhost:5180/");
await p.waitForTimeout(1800); await shot("01-sign-in");
await p.getByRole("button", { name: /Sign in with Google/ }).click();
await p.waitForTimeout(2500);

// Bulk import from Settings
await nav("Settings"); await shot("09-settings");
await p.getByText("Import", { exact: true }).first().click().catch(() => {});
await p.waitForTimeout(800);
await p.locator('input[type=file][accept*="json"]').setInputFiles(here("seed.json"));
await p.waitForTimeout(900);
await p.getByRole("button", { name: "Import into my sheet" }).click();
await p.waitForTimeout(2500); await shot("08-import");

await nav("Home"); await p.mouse.move(640, 400); await shot("02-home");
await nav("Library"); await shot("03-library");
await p.getByText("Chelbesa").first().click(); await p.waitForTimeout(1500); await shot("04-coffee-spider");
await p.getByRole("button", { name: "Fresh mango" }).first().click().catch(() => {}); await p.waitForTimeout(1200);
await p.getByRole("button", { name: "Fresh mango" }).first().click().catch(() => {}); await p.waitForTimeout(600);
await p.getByText("Aura", { exact: true }).first().click();
await p.waitForTimeout(1500); await shot("05-coffee-aura");
await p.getByText("Blob", { exact: true }).first().click();
await p.waitForTimeout(1500);
await p.getByText("Spider", { exact: true }).first().click();
await glide(1500, 10); await shot("06-coffee-brews");
await p.evaluate(() => scrollTo(0, 0)); await p.waitForTimeout(600);

// Roaster QR card
await p.getByRole("button", { name: /QR|share|card/i }).first().click().catch((e) => console.log("qr:", e.message));
await p.waitForTimeout(1800); await shot("10-qr-card");
await p.keyboard.press("Escape"); await p.waitForTimeout(800);

// Log a filter brew
await nav("Brew");
await p.getByText("Filter", { exact: true }).first().click();
await p.waitForTimeout(1500); await shot("07-brew-form");
await glide(700); await glide(-700);
await p.getByRole("button", { name: /Log brew/i }).first().click();
await p.waitForTimeout(2500); await shot("11-brew-logged");

// Dark theme
await nav("Home");
await p.getByRole("button", { name: /dark theme/i }).first().click(); await p.waitForTimeout(1200); await shot("12-dark");
await nav("Library"); await p.getByText("Mofa").first().click(); await p.waitForTimeout(2000);
await p.getByRole("button", { name: /light theme/i }).first().click(); await p.waitForTimeout(800);

const v = p.video(); await ctx.close(); console.log("video", await v.path());

await b.close();
