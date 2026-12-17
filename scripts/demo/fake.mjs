// Fake Google sign-in Worker + Sheets/Drive API for demo captures. In-memory, per browser context.
const AUTH = "https://et-auth.liewjiaen.com";
const APP = "http://localhost:5180";

export async function installFake(ctx) {
  const book = { id: null, tabs: {} }; // title -> { sheetId, rows: Cell[][] }
  const cors = { "Access-Control-Allow-Origin": APP, "Access-Control-Allow-Credentials": "true",
    "Access-Control-Allow-Methods": "GET,POST,PUT,OPTIONS", "Access-Control-Allow-Headers": "Authorization,Content-Type" };
  const json = (route, body, status = 200) => route.fulfill({ status, headers: { ...cors, "Content-Type": "application/json" }, body: JSON.stringify(body) });

  const colN = (s) => [...s].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0) - 1;
  const split = (r) => { const d = decodeURIComponent(r); const i = d.indexOf("!"); return i < 0 ? [d, ""] : [d.slice(0, i), d.slice(i + 1)]; };
  const rows = (t) => (book.tabs[t] ??= { sheetId: Object.keys(book.tabs).length + 1, rows: [] }).rows;
  const trim = (v) => { const c = v.map((r) => { r = [...r]; while (r.length && (r.at(-1) === "" || r.at(-1) == null)) r.pop(); return r; }); while (c.length && !c.at(-1).length) c.pop(); return c; };
  function read(range) {
    const [t, a1] = split(range); const r = rows(t);
    if (!a1) return trim(r);
    if (/^\d+:\d+$/.test(a1)) { const [a, b] = a1.split(":").map(Number); return trim(r.slice(a - 1, b)); }
    const m = /^([A-Z]+):([A-Z]+)$/.exec(a1);
    if (m) { const a = colN(m[1]), b = colN(m[2]); return r.map((row) => row.slice(a, b + 1)); }
    return trim(r);
  }
  function write(range, values) {
    const [t, a1] = split(range); const r = rows(t);
    const m = /^([A-Z]+)(\d+)/.exec(/^\d+:/.test(a1) ? "A" + a1.split(":")[0] : a1 || "A1"); if (!m) throw new Error("range " + range); const c0 = colN(m[1]), r0 = Number(m[2]) - 1;
    values.forEach((vals, i) => { const row = (r[r0 + i] ??= []); vals.forEach((v, j) => { while (row.length < c0 + j) row.push(""); row[c0 + j] = v; }); });
  }
  const meta = () => ({ sheets: Object.entries(book.tabs).map(([title, s]) => ({ properties: { sheetId: s.sheetId, title, gridProperties: { columnCount: 200 } } })) });

  await ctx.route(`${AUTH}/**`, async (route) => {
    const req = route.request(); const u = new URL(req.url());
    if (req.method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors });
    if (u.pathname === "/login") return route.fulfill({ status: 302, headers: { Location: `${u.searchParams.get("return")}/?auth=ok` } });
    if (u.pathname === "/refresh") return json(route, { access_token: "demo", expires_in: 3600 });
    return json(route, { ok: true });
  });

  await ctx.route("https://www.googleapis.com/drive/**", (route) => {
    if (route.request().method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors });
    const u = new URL(route.request().url());
    if (u.pathname.endsWith("/files")) return json(route, { files: book.id ? [{ id: book.id }] : [] });
    return json(route, { id: book.id, trashed: false });
  });

  await ctx.route("https://sheets.googleapis.com/**", async (route) => {
    const req = route.request(); const m = req.method();
    if (m === "OPTIONS") return route.fulfill({ status: 204, headers: cors });
    const u = new URL(req.url()); const p = u.pathname.replace("/v4/spreadsheets", "");
    const body = req.postData() ? JSON.parse(req.postData()) : {};
    if (p === "" && m === "POST") {
      book.id = "demo-sheet";
      for (const s of body.sheets) rows(s.properties.title);
      return json(route, { spreadsheetId: book.id, ...meta() });
    }
    const rest = p.replace(`/${book.id}`, "");
    if (rest === "/values:batchGet") return json(route, { valueRanges: u.searchParams.getAll("ranges").map((r) => ({ values: read(r) })) });
    if (rest === "/values:batchUpdate") { for (const d of body.data) write(d.range, d.values); return json(route, {}); }
    if (rest === ":batchUpdate") {
      for (const q of body.requests ?? []) {
        const d = q.deleteDimension?.range;
        if (d && d.dimension === "ROWS") { const t = Object.entries(book.tabs).find(([, s]) => s.sheetId === d.sheetId)?.[1]; t?.rows.splice(d.startIndex, d.endIndex - d.startIndex); }
      }
      return json(route, {});
    }
    if (rest === "" && m === "GET") return json(route, meta());
    const v = /^\/values\/([^:]+)(:append)?$/.exec(rest);
    if (v && v[2]) { const t = split(v[1])[0]; const r = rows(t); for (const row of body.values) r.push(row); return json(route, {}); }
    if (v && m === "PUT") { write(v[1], body.values); return json(route, {}); }
    if (v) return json(route, { values: read(v[1]) });
    return json(route, { error: { message: `fake: ${m} ${p}` } }, 400);
  });
}
