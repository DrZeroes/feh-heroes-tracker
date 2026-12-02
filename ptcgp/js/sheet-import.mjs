// ptcgp/js/sheet-import.mjs - import unique depuis le Google Sheet « PTCGP Tracking » (un onglet par extension).
// Lecture via l'export CSV public de Google (gviz) : le tableur doit être partagé « toute personne disposant du lien ».
import { PROMO_TAB } from '../scripts/lib/normalize.mjs';

const TAB_TO_SET = Object.fromEntries(Object.entries(PROMO_TAB).map(([set, tab]) => [tab, set]));

export function sheetIdFromUrl(url) {
  const m = String(url ?? '').match(/\/spreadsheets\/d\/([A-Za-z0-9_-]{20,})/);
  return m ? m[1] : null;
}

export const tabNameFor = (code) => PROMO_TAB[code] ?? code;
export const csvUrl = (id, tab) => `https://docs.google.com/spreadsheets/d/${id}/gviz/tq?tqx=out:csv&headers=0&sheet=${encodeURIComponent(tab)}`;

export function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"') {
        if (text[i + 1] === '"') { field += '"'; i += 1; } else quoted = false;
      } else field += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') { row.push(field); field = ''; }
    else if (ch === '\n') { row.push(field); rows.push(row); row = []; field = ''; }
    else if (ch !== '\r') field += ch;
  }
  if (field !== '' || row.length) { row.push(field); rows.push(row); }
  return rows;
}

const ID_RE = /^([A-Za-z0-9-]+)\s+(\d{1,3})$/;

export function parseSetTab(rows, setCode) {
  const header = rows.slice(0, 3).find((r) => r.some((c) => c.trim() === 'Max'));
  const countCol = header ? header.findIndex((c) => c.trim() === 'Max') + 1 : -1;
  const out = [];
  for (const r of rows) {
    const m = ID_RE.exec((r[1] ?? '').trim());
    if (!m) continue;
    const set = TAB_TO_SET[m[1]] ?? m[1];
    if (set !== setCode) continue;
    const owned = (r[0] ?? '').trim().toUpperCase() === 'TRUE';
    const n = countCol >= 0 ? Number.parseInt(r[countCol] ?? '', 10) : Number.NaN;
    out.push({ id: `${set}-${m[2].padStart(3, '0')}`, count: owned ? Math.max(1, Number.isFinite(n) ? n : 0) : 0 });
  }
  return out;
}

export async function importSheet({ url, setCodes, fetchImpl = globalThis.fetch, catalogIds = new Set() }) {
  const id = sheetIdFromUrl(url);
  if (!id) throw new Error('sheet.badUrl');
  const cards = {};
  const missingTabs = [];
  let read = 0;
  let first = true;
  for (const code of setCodes) {
    let res;
    try {
      res = await fetchImpl(csvUrl(id, tabNameFor(code)));
    } catch {
      // navigateur : un tableur privé redirige vers accounts.google.com sans CORS → fetch lève une TypeError
      throw new Error(first ? 'sheet.unreachable' : 'sheet.network');
    }
    first = false;
    if (!res.ok) { missingTabs.push(code); continue; }
    const text = await res.text();
    if (/^\s*(<!doctype|<html)/i.test(text)) throw new Error('sheet.private');
    const rows = parseSetTab(parseCsv(text), code);
    if (!rows.length) { missingTabs.push(code); continue; }
    for (const row of rows) {
      read += 1;
      if (row.count > 0) cards[row.id] = Math.min(99, row.count);
    }
  }
  if (read === 0) throw new Error('sheet.empty');
  const unknown = Object.keys(cards).filter((k) => !catalogIds.has(k)).length;
  return { cards, missingTabs, read, unknown };
}
