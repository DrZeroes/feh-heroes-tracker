// fgo/scripts/lib/fandom.mjs - calendrier NA du Fate/Grand Order Wiki (fandom, CC BY-SA) :
// feuille de route des événements à venir (mois estimé) + événements NA passés (dates réelles),
// chacun relié à sa page JP (dates JP exactes). Sert à recaler l'estimation des bannières NA.
export const WIKI = 'https://fategrandorder.fandom.com';
export const API = `${WIKI}/api.php`;
export const UPCOMING_PAGE = 'Event_List_(US)/Upcoming_Events';
export const pastPage = (year) => `Event_List_(US)/${year}_Events`;
export const fileUrl = (name) => `${WIKI}/wiki/Special:FilePath/${encodeURIComponent(name.replace(/ /g, '_'))}`;

const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
const pad = (n) => String(n).padStart(2, '0');
const monthIndex = (s) => MONTHS.indexOf(String(s).toLowerCase());

const field = (block, key) => {
  const m = block.match(new RegExp(`^\\|\\s*${key}\\s*=\\s*(.*)$`, 'm'));
  const v = m?.[1]?.trim();
  return v && !v.startsWith('|') ? v : null; // « |end= » vide suivi d'un autre champ sur la même ligne
};
const templates = (text, name) => [...String(text || '').matchAll(new RegExp(`\\{\\{${name}\\s*\\n([\\s\\S]*?)\\n\\}\\}`, 'g'))].map((m) => m[1]);
const linkParts = (v) => {
  const [page, display] = String(v).split('{{!}}').map((x) => x.trim());
  return { page, name: display || page };
};

// « December 11, 2024 18:00 » → '2024-12-11' (date affichée, heure JP ignorée).
export function wikiDate(s) {
  const m = String(s || '').match(/([A-Za-z]+)\s+(\d{1,2}),\s*(\d{4})/);
  if (!m || monthIndex(m[1]) < 0) return null;
  return `${m[3]}-${pad(monthIndex(m[1]) + 1)}-${pad(Number(m[2]))}`;
}
// « December 2026 » → '2026-12'.
export function etaMonth(s) {
  const m = String(s || '').match(/^([A-Za-z]+)\s+(\d{4})$/);
  return m && monthIndex(m[1]) >= 0 ? `${m[2]}-${pad(monthIndex(m[1]) + 1)}` : null;
}

// Feuille de route : [{ page, name, eta: 'YYYY-MM', image }] (lignes modèle et liens « # » ignorés).
export function parseUpcoming(wikitext) {
  return templates(wikitext, 'EtaEventNA').map((b) => {
    const { page, name } = linkParts(field(b, 'event') || '');
    const image = field(b, 'image');
    return { page, name, eta: etaMonth(field(b, 'eta')), image: image ? decodeURIComponent(image) : null };
  }).filter((e) => e.page && e.page !== '#' && e.eta);
}

// Événements NA passés d'une page annuelle : [{ page, naStart: 'YYYY-MM-DD' }] ; page JP = titre sans « (US) ».
export function parsePast(wikitext, year) {
  return templates(wikitext, 'PastEvent').map((b) => {
    const page = (field(b, 'event') || '').replace(/\s*\(US\)\s*$/, '').trim();
    const d = String(field(b, 'start') || '').match(/^([A-Za-z]+)\s+(\d{1,2})$/);
    if (!page || !d || monthIndex(d[1]) < 0) return null;
    return { page, naStart: `${year}-${pad(monthIndex(d[1]) + 1)}-${pad(Number(d[2]))}` };
  }).filter(Boolean);
}

// En-tête d'une page d'événement JP → { startJP, endJP } (null si absent).
export function parseJpHeader(content) {
  const hdr = templates(content, 'EventHeaderJP')[0];
  if (!hdr) return null;
  const startJP = wikiDate(field(hdr, 'start'));
  if (!startJP) return null;
  return { startJP, endJP: wikiDate(field(hdr, 'end')) || wikiDate(field(hdr, 'displayend')) || startJP };
}

const HEADERS = { 'user-agent': 'fgo-companion-site (static fan site; weekly)' };
async function api(params, fetchImpl) {
  const url = `${API}?${new URLSearchParams({ format: 'json', formatversion: '2', ...params })}`;
  const r = await fetchImpl(url, { headers: HEADERS });
  if (!r.ok) throw new Error(`fandom HTTP ${r.status}`);
  return r.json();
}
async function wikitext(page, fetchImpl) {
  const j = await api({ action: 'parse', page, prop: 'wikitext', redirects: '1' }, fetchImpl);
  if (typeof j?.parse?.wikitext !== 'string') throw new Error(`fandom: page ${page} introuvable`);
  return j.parse.wikitext;
}
// Contenu de plusieurs pages (par lots de 50, redirections suivies) → Map(titre demandé → contenu).
async function pages(titles, fetchImpl) {
  const out = new Map();
  const uniq = [...new Set(titles)];
  for (let i = 0; i < uniq.length; i += 50) {
    const batch = uniq.slice(i, i + 50);
    const j = await api({ action: 'query', prop: 'revisions', rvprop: 'content', rvslots: 'main', redirects: '1', titles: batch.join('|') }, fetchImpl);
    const alias = new Map();
    for (const r of [...(j?.query?.normalized || []), ...(j?.query?.redirects || [])]) alias.set(r.to, r.from);
    for (const p of j?.query?.pages || []) {
      const content = p?.revisions?.[0]?.slots?.main?.content;
      if (typeof content !== 'string') continue;
      let t = p.title;
      out.set(t, content);
      while (alias.has(t)) { t = alias.get(t); out.set(t, content); }
    }
  }
  return out;
}

// Calendrier complet. upcoming : événements à venir avec dates JP ; anchors : événements NA passés
// (12 derniers mois) avec date NA réelle et date JP → décalage réel observé.
export async function fetchRoadmap({ fetchImpl = globalThis.fetch, now = new Date() } = {}) {
  const year = now.getUTCFullYear();
  const upcoming = parseUpcoming(await wikitext(UPCOMING_PAGE, fetchImpl));
  const past = [];
  for (const y of [year - 1, year]) {
    try { past.push(...parsePast(await wikitext(pastPage(y), fetchImpl), y)); } catch { /* année absente */ }
  }
  const since = new Date(now.getTime() - 365 * 86400000).toISOString().slice(0, 10);
  const today = now.toISOString().slice(0, 10);
  const recent = past.filter((p) => p.naStart >= since && p.naStart <= today);
  const content = await pages([...upcoming.map((e) => e.page), ...recent.map((p) => p.page)], fetchImpl);
  const jp = (page) => parseJpHeader(content.get(page) ?? content.get(page.replace(/_/g, ' ')));

  const events = upcoming.map((e) => ({ ...e, ...(jp(e.page) || {}), image: e.image ? fileUrl(e.image) : null }));
  const anchors = [];
  for (const p of recent) {
    const d = jp(p.page);
    if (!d) continue; // campagne propre au NA, ou page JP nommée autrement
    const lag = Math.round((Date.parse(p.naStart) - Date.parse(d.startJP)) / 86400000);
    anchors.push({ page: p.page, naStart: p.naStart, startJP: d.startJP, lag });
  }
  const kept = keepConsistent(anchors).sort((a, b) => a.startJP.localeCompare(b.startJP));
  return { events, anchors: kept, lagDays: median(kept.map((a) => a.lag)) };
}

export function median(xs) {
  if (!xs.length) return null;
  const v = [...xs].sort((a, b) => a - b);
  const m = Math.floor(v.length / 2);
  return v.length % 2 ? v[m] : Math.round((v[m - 1] + v[m]) / 2);
}
// Écarte les points aberrants (rediffusion ou campagne reliée à la mauvaise page JP) : > 45 j de la médiane.
export function keepConsistent(anchors, tolerance = 45) {
  const m = median(anchors.map((a) => a.lag));
  return m == null ? [] : anchors.filter((a) => Math.abs(a.lag - m) <= tolerance);
}
