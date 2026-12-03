// fgo/js/ce-sheet.mjs - lit un tableau de Craft Essences (copier-coller ou export TSV/CSV d'un tableur)
// et le convertit en section `ces` de la collection. Pur, sans DOM.
// Colonnes reconnues (en-tête, casse et accents ignorés) : « num » (n° de collection), « obtenu »
// (OUI / NON), « fusion » (limit break 0-4, 4 = MLB), « nb » (exemplaires), « niveau » / « lv ».
// Les autres colonnes (nom, rareté…) servent au contrôle.

const fold = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
const words = (s) => fold(s).replace(/[^a-z0-9]+/g, ' ').trim().split(' ').filter((w) => w.length > 1);

function splitter(headerLine) {
  if (headerLine.includes('\t')) return (l) => l.split('\t');
  const sep = headerLine.includes(';') ? ';' : ',';
  return (l) => {
    const out = [];
    let cur = '';
    let q = false;
    for (const ch of l) {
      if (ch === '"') q = !q;
      else if (ch === sep && !q) { out.push(cur); cur = ''; } else cur += ch;
    }
    out.push(cur);
    return out;
  };
}

const YES = /^(oui|yes|y|x|1|true|✓|✔)$/;

const key = (s) => words(s).join(' ');
// Similarité de Dice sur les paires de lettres (0 à 1) : tolère les fautes de frappe.
export function similarity(a, b) {
  const pairs = (s) => { const k = key(s).replace(/ /g, ''); const m = new Map(); for (let i = 0; i < k.length - 1; i++) { const p = k.slice(i, i + 2); m.set(p, (m.get(p) || 0) + 1); } return m; };
  const pa = pairs(a);
  const pb = pairs(b);
  const na = [...pa.values()].reduce((x, y) => x + y, 0);
  const nb = [...pb.values()].reduce((x, y) => x + y, 0);
  if (!na || !nb) return key(a) === key(b) ? 1 : 0;
  let common = 0;
  for (const [p, n] of pa) common += Math.min(n, pb.get(p) || 0);
  return (2 * common) / (na + nb);
}
// Noms proches ? (fautes de frappe, ponctuation et casse tolérées)
export const namesMatch = (a, b) => !key(a) || !key(b) || similarity(a, b) >= 0.6;

// CE du catalogue dont le nom est nettement le plus proche du nom du tableur (sinon null).
function byName(name, ces) {
  let best = null;
  let second = 0;
  for (const c of ces) {
    const v = similarity(name, c.name);
    if (!best || v > best.v) { if (best) second = best.v; best = { c, v }; } else if (v > second) second = v;
  }
  return best && best.v >= 0.8 && best.v - second >= 0.1 ? best.c : null;
}

// text : contenu du tableau ; ces : catalogue [{ id, name }].
// → { ces: { id: { lb, copies, level? } }, imported, unknown: [{ num, name }], mismatched: [{ num, sheet, catalog }],
//     corrected: [{ num, sheet, id, catalog }] } — un n° dont le nom ne colle pas est corrigé si le nom
//     désigne sans ambiguïté une autre CE ; sinon il est gardé et signalé (mismatched).
export function parseCeSheet(text, ces) {
  const lines = String(text || '').split(/\r?\n/);
  const hi = lines.findIndex((l) => /(^|[\t;,])\s*num\s*([\t;,]|$)/i.test(l));
  if (hi < 0) throw new Error('ceSheet.noHeader');
  const split = splitter(lines[hi]);
  const head = split(lines[hi]).map(fold);
  const col = (re) => head.findIndex((x) => re.test(x));
  const cNum = col(/^num/);
  const cOwn = col(/^obtenu|^owned|^possede/);
  const cLb = col(/^fusion|^lb|^limit/);
  const cName = col(/^name|^nom/);
  const cCopies = col(/^nb$|^copies|^exemplaires/);
  const cLevel = col(/^niveau|^lv|^level/);
  const byId = new Map((ces || []).map((c) => [c.id, c]));

  const out = {};
  const unknown = [];
  const mismatched = [];
  const corrected = [];
  for (const line of lines.slice(hi + 1)) {
    if (!line.trim()) continue;
    const cells = split(line);
    const num = Number(String(cells[cNum] ?? '').replace(',', '.'));
    if (!Number.isInteger(num) || num <= 0) continue;
    if (cOwn >= 0 && !YES.test(fold(cells[cOwn]))) continue;
    const name = cName >= 0 ? String(cells[cName] ?? '').trim() : '';
    let ce = byId.get(num);
    if (name && !(ce && namesMatch(name, ce.name))) {
      const alt = byName(name, ces || []);
      if (alt) { corrected.push({ num, sheet: name, id: alt.id, catalog: alt.name }); ce = alt; }
      else if (ce && !mismatched.some((m) => m.num === num)) mismatched.push({ num, sheet: name, catalog: ce.name });
    }
    if (!ce) { if (!unknown.some((u) => u.num === num)) unknown.push({ num, name }); continue; }
    const id = ce.id;
    const raw = cLb >= 0 ? Number(String(cells[cLb] ?? '').replace(',', '.')) : NaN;
    const lb = Number.isFinite(raw) ? Math.max(0, Math.min(4, Math.round(raw))) : 0;
    const num0 = (c) => (c >= 0 ? Number(String(cells[c] ?? '').replace(',', '.')) : NaN);
    const copies = num0(cCopies);
    const level = num0(cLevel);
    const prev = out[id]; // ligne en double : on garde la plus avancée
    const next = { lb: Math.max(lb, prev?.lb ?? 0), copies: Math.max(Number.isInteger(copies) && copies >= 1 ? copies : 1, prev?.copies ?? 1) };
    const lv = Math.max(Number.isInteger(level) && level >= 1 ? level : 0, prev?.level ?? 0);
    if (lv) next.level = lv;
    out[id] = next;
  }
  return { ces: out, imported: Object.keys(out).length, unknown, mismatched, corrected };
}
