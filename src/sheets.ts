import { DEMO, local } from "./demo.ts";
import { api, forgetAccount } from "./google.ts";
import { DATE_COLS, SHEET_TITLE, TABS, TAB_NAMES, type Cell, type Rec, type Tab } from "./schema.ts";

const SHEETS = "https://sheets.googleapis.com/v4/spreadsheets";
const DRIVE = "https://www.googleapis.com/drive/v3/files";
const ID_KEY = "et.sheetId";

export type Headers = Record<Tab, string[]>;
export interface Loaded { id: string; headers: Headers; rows: Record<Tab, Rec[]> }

const col = (i: number) => {
  let s = "";
  for (i++; i > 0; i = Math.floor((i - 1) / 26)) s = String.fromCharCode(65 + ((i - 1) % 26)) + s;
  return s;
};
const range = (tab: Tab, a1 = "") => encodeURIComponent(a1 ? `${tab}!${a1}` : tab);
const toCell = (v: Cell | undefined): Cell => (v == null ? "" : v);

function remember(id: string) {
  try {
    // A different sheet than last time: another Google account signed in (or the old sheet is gone),
    // so the copy and drafts on this device aren't this account's. A failed check of a sheet this account
    // still has can't land here: the lookup keeps the cached id when it lists it.
    const prev = local.getItem(ID_KEY);
    if (prev && prev !== id) forgetAccount();
    local.setItem(ID_KEY, id);
  } catch { /* storage blocked */ }
}

type SheetProps = { properties: { sheetId: number; title: Tab } };

/** Find the app's sheet, or create it with seed rows. */
export async function findOrCreate(seed: Partial<Record<Tab, Rec[]>>): Promise<string> {
  let cached: string | null = null;
  try { cached = local.getItem(ID_KEY); } catch { /* storage blocked */ }
  if (cached) {
    try {
      const f = await api<{ trashed?: boolean }>(`${DRIVE}/${cached}?fields=id,trashed`);
      if (!f.trashed) return cached;
    } catch { /* gone or no longer ours: look it up again */ }
  }
  // No name filter: drive.file only sees files this app made, and it makes just this one, so a renamed sheet is still found.
  const q = "mimeType='application/vnd.google-apps.spreadsheet' and trashed=false";
  const found = await api<{ files: { id: string }[] }>(`${DRIVE}?q=${encodeURIComponent(q)}&fields=files(id)&orderBy=createdTime`);
  if (found.files.length) {
    // The cached sheet if it is still listed (its check above only hit a passing error), else the oldest.
    const id = found.files.find((f) => f.id === cached)?.id ?? found.files[0].id;
    // Set-up cut short after the create (it is remembered only once done): finish the tabs left without headers,
    // else the sheet has no gear and no brew fields.
    const heads = await api<{ valueRanges: { values?: Cell[][] }[] }>(
      `${SHEETS}/${id}/values:batchGet?${TAB_NAMES.map((t) => `ranges=${range(t, "1:1")}`).join("&")}`,
    );
    const bare = TAB_NAMES.filter((_, i) => !heads.valueRanges[i]?.values?.length);
    if (bare.length) {
      const meta = await api<{ sheets: SheetProps[] }>(`${SHEETS}/${id}?fields=sheets.properties(sheetId,title)`);
      await setUp(id, seed, meta.sheets.filter((s) => bare.includes(s.properties.title)));
    }
    remember(id);
    return id;
  }

  const created = await api<{ spreadsheetId: string; sheets: SheetProps[] }>(SHEETS, {
    method: "POST",
    body: JSON.stringify({
      properties: { title: SHEET_TITLE },
      // Default grids are 26 columns wide; Brews alone has 40.
      sheets: TAB_NAMES.map((title) => ({
        properties: { title, gridProperties: { frozenRowCount: 1, columnCount: TABS[title].length + 10 } },
      })),
    }),
  });
  const id = created.spreadsheetId;
  await setUp(id, seed, created.sheets);
  remember(id);
  return id;
}

/** Header row, seed rows, bold header and date formats for the given tabs. */
async function setUp(id: string, seed: Partial<Record<Tab, Rec[]>>, sheets: SheetProps[]) {
  await api(`${SHEETS}/${id}/values:batchUpdate`, {
    method: "POST",
    body: JSON.stringify({
      valueInputOption: "RAW",
      data: sheets.map(({ properties: { title: tab } }) => {
        const header = [...TABS[tab]] as string[];
        return { range: `${tab}!A1`, values: [header, ...(seed[tab] ?? []).map((r) => header.map((h) => toCell(r[h])))] };
      }),
    }),
  });
  const requests = sheets.flatMap(({ properties: { sheetId, title } }) => {
    const header = TABS[title] as readonly string[];
    const bold = {
      repeatCell: {
        range: { sheetId, startRowIndex: 0, endRowIndex: 1 },
        cell: { userEnteredFormat: { textFormat: { bold: true } } },
        fields: "userEnteredFormat.textFormat.bold",
      },
    };
    const dates = Object.entries(DATE_COLS[title] ?? {}).map(([key, pattern]) => {
      const c = header.indexOf(key);
      return {
        repeatCell: {
          range: { sheetId, startRowIndex: 1, startColumnIndex: c, endColumnIndex: c + 1 },
          cell: { userEnteredFormat: { numberFormat: { type: "DATE_TIME", pattern } } },
          fields: "userEnteredFormat.numberFormat",
        },
      };
    });
    return [bold, ...dates];
  });
  await api(`${SHEETS}/${id}:batchUpdate`, { method: "POST", body: JSON.stringify({ requests }) });
}

export async function loadAll(id: string): Promise<Loaded> {
  const qs = TAB_NAMES.map((t) => `ranges=${range(t)}`).join("&");
  const r = await api<{ valueRanges: { values?: Cell[][] }[] }>(
    `${SHEETS}/${id}/values:batchGet?${qs}&valueRenderOption=UNFORMATTED_VALUE&dateTimeRenderOption=SERIAL_NUMBER`,
  );
  const headers = {} as Headers;
  const rows = {} as Record<Tab, Rec[]>;
  TAB_NAMES.forEach((tab, i) => {
    const [head = [], ...body] = r.valueRanges[i]?.values ?? [];
    headers[tab] = head.map(String);
    rows[tab] = body
      .map((v) => Object.fromEntries(headers[tab].map((h, j) => [h, v[j] === "" ? null : (v[j] ?? null)])) as Rec)
      .filter((rec) => Object.values(rec).some((x) => x != null && x !== ""));
  });
  return { id, headers, rows };
}

/**
 * Re-read the live header row (another device or a hand edit may have changed it),
 * append any missing columns, widen the grid if needed. Mutates and returns headers[tab].
 */
async function ensureColumns(id: string, headers: Headers, tab: Tab, keys: string[]) {
  const live = await api<{ values?: Cell[][] }>(`${SHEETS}/${id}/values/${range(tab, "1:1")}`);
  const header = headers[tab];
  header.splice(0, header.length, ...(live.values?.[0] ?? []).map(String));
  const missing = [...new Set(keys)].filter((k) => !header.includes(k));
  if (!missing.length) return header;
  const meta = await api<{ sheets: { properties: { sheetId: number; title: string; gridProperties: { columnCount: number } } }[] }>(
    `${SHEETS}/${id}?fields=sheets.properties(sheetId,title,gridProperties.columnCount)`,
  );
  const p = meta.sheets.find((s) => s.properties.title === tab)?.properties;
  const need = header.length + missing.length - (p?.gridProperties.columnCount ?? 0);
  if (p && need > 0) {
    await api(`${SHEETS}/${id}:batchUpdate`, {
      method: "POST",
      body: JSON.stringify({ requests: [{ appendDimension: { sheetId: p.sheetId, dimension: "COLUMNS", length: need + 5 } }] }),
    });
  }
  header.push(...missing);
  await api(`${SHEETS}/${id}/values/${range(tab, "1:1")}?valueInputOption=RAW`, {
    method: "PUT",
    body: JSON.stringify({ values: [header] }),
  });
  return header;
}

export async function append(id: string, headers: Headers, tab: Tab, recs: Rec[]) {
  if (DEMO || !recs.length) return; // the demo has no sheet: its data is the app's own copy (writeCache)
  const header = await ensureColumns(id, headers, tab, recs.flatMap(Object.keys));
  await api(`${SHEETS}/${id}/values/${range(tab, "A1")}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`, {
    method: "POST",
    body: JSON.stringify({ values: recs.map((r) => header.map((h) => toCell(r[h]))) }),
  });
}

/**
 * Update the row whose `idKey` matches, or append it. Only columns present in `rec`
 * are written, so values typed into other columns of the sheet are kept.
 */
export const upsert = (id: string, headers: Headers, tab: Tab, rec: Rec, idKey = "id") => upsertMany(id, headers, tab, [rec], idKey);

/** upsert for several records: one id-column read and one batch write. */
export async function upsertMany(id: string, headers: Headers, tab: Tab, recs: Rec[], idKey = "id") {
  if (DEMO || !recs.length) return;
  for (const r of recs) if (r[idKey] == null || r[idKey] === "") throw new Error(`${tab} record has no ${idKey}`);
  const header = await ensureColumns(id, headers, tab, recs.flatMap(Object.keys));
  const c = header.indexOf(idKey);
  const ids = await api<{ values?: Cell[][] }>(
    `${SHEETS}/${id}/values/${range(tab, `${col(c)}:${col(c)}`)}?valueRenderOption=UNFORMATTED_VALUE`,
  );
  const rows = new Map<string, number>();
  (ids.values ?? []).forEach((v, i) => { const k = String(v[0] ?? ""); if (i > 0 && k && !rows.has(k)) rows.set(k, i); });
  const rowOf = (key: unknown) => rows.get(String(key)) ?? -1;
  const fresh = recs.filter((r, i) => rowOf(r[idKey]) < 0 && recs.findIndex((x) => String(x[idKey]) === String(r[idKey])) === i);
  const data = recs.filter((r) => rowOf(r[idKey]) >= 0).flatMap((r) => Object.keys(r).map((k) => ({
    range: `${tab}!${col(header.indexOf(k))}${rowOf(r[idKey]) + 1}`, values: [[toCell(r[k])]],
  })));
  if (data.length) {
    await api(`${SHEETS}/${id}/values:batchUpdate`, {
      method: "POST",
      body: JSON.stringify({ valueInputOption: "RAW", data }),
    });
  }
  await append(id, headers, tab, fresh);
}

/** Delete every row whose `idKey` cell is one of `ids`. Rows are found fresh, so hand edits can't shift the target. */
export async function deleteRows(id: string, _headers: Headers, tab: Tab, idKey: string, ids: string[]) {
  if (DEMO || !ids.length) return;
  const head = await api<{ values?: Cell[][] }>(`${SHEETS}/${id}/values/${range(tab, "1:1")}`);
  const c = (head.values?.[0] ?? []).map(String).indexOf(idKey);
  if (c < 0) return;
  const colVals = await api<{ values?: Cell[][] }>(
    `${SHEETS}/${id}/values/${range(tab, `${col(c)}:${col(c)}`)}?valueRenderOption=UNFORMATTED_VALUE`,
  );
  const want = new Set(ids);
  const rows = (colVals.values ?? []).map((v, i) => (i > 0 && want.has(String(v[0] ?? "")) ? i : -1)).filter((i) => i > 0);
  if (!rows.length) return;
  const meta = await api<{ sheets: { properties: { sheetId: number; title: string } }[] }>(`${SHEETS}/${id}?fields=sheets.properties(sheetId,title)`);
  const sheetId = meta.sheets.find((s) => s.properties.title === tab)?.properties.sheetId;
  if (sheetId == null) return;
  // Bottom up, so earlier deletions don't move the rows still to delete.
  const requests = rows.sort((a, b) => b - a).map((i) => ({
    deleteDimension: { range: { sheetId, dimension: "ROWS", startIndex: i, endIndex: i + 1 } },
  }));
  await api(`${SHEETS}/${id}:batchUpdate`, { method: "POST", body: JSON.stringify({ requests }) });
}

/** Delete rows whose cells equal every value in `match` (for tabs keyed by more than one column). */
export async function deleteWhere(id: string, tab: Tab, match: Record<string, string>) {
  const all = await api<{ values?: Cell[][] }>(`${SHEETS}/${id}/values/${range(tab, "A:ZZ")}?valueRenderOption=UNFORMATTED_VALUE`);
  const [head = [], ...rest] = all.values ?? [];
  const cols = Object.entries(match).map(([k, v]) => [head.map(String).indexOf(k), v] as const);
  if (cols.some(([c]) => c < 0)) return;
  const rows = rest.map((r, i) => (cols.every(([c, v]) => String(r[c] ?? "") === v) ? i + 1 : -1)).filter((i) => i > 0);
  if (!rows.length) return;
  const meta = await api<{ sheets: { properties: { sheetId: number; title: string } }[] }>(`${SHEETS}/${id}?fields=sheets.properties(sheetId,title)`);
  const sheetId = meta.sheets.find((s) => s.properties.title === tab)?.properties.sheetId;
  if (sheetId == null) return;
  const requests = rows.sort((a, b) => b - a).map((i) => ({
    deleteDimension: { range: { sheetId, dimension: "ROWS", startIndex: i, endIndex: i + 1 } },
  }));
  await api(`${SHEETS}/${id}:batchUpdate`, { method: "POST", body: JSON.stringify({ requests }) });
}

export const sheetUrl =(id: string) => `https://docs.google.com/spreadsheets/d/${id}/edit`;
