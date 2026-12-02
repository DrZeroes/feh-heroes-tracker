// fgo/js/banners.mjs - bannières NA à venir, estimées à partir des bannières JP : date JP + décalage NA
// (mesuré sur les derniers événements NA), ramenée dans le mois annoncé par le wiki quand la bannière
// appartient à un événement de sa feuille de route.
const DAY = 86400000;
export const addDays = (iso, days) => new Date(Date.parse(iso) + days * DAY).toISOString().slice(0, 10);
const daysBetween = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / DAY);
const monthEnd = (ym) => new Date(Date.UTC(Number(ym.slice(0, 4)), Number(ym.slice(5, 7)), 0)).toISOString().slice(0, 10);

// Événement du wiki auquel appartient une bannière : début JP de la bannière dans la fenêtre JP de
// l'événement (1 jour de marge avant) ; si plusieurs, celui qui a commencé le plus près.
export function matchEvent(banner, events = []) {
  let best = null;
  for (const e of events) {
    if (!e.startJP || !e.eta) continue;
    const from = daysBetween(e.startJP, banner.startJP);
    if (from < -1 || banner.startJP > (e.endJP || e.startJP)) continue;
    if (!best || Math.abs(from) < best.d) best = { e, d: Math.abs(from) };
  }
  return best?.e ?? null;
}

// Décale [start, end] pour que start tombe dans le mois 'YYYY-MM' (durée conservée).
export function clampToMonth(start, end, ym) {
  const lo = `${ym}-01`;
  const hi = monthEnd(ym);
  const shift = start < lo ? daysBetween(start, lo) : start > hi ? daysBetween(start, hi) : 0;
  return shift ? [addDays(start, shift), addDays(end, shift)] : [start, end];
}

// banners : [{ id, startJP, endJP, servants:[id] … }] ; col : collection (servants possédés, wanted) ;
// events : feuille de route du wiki ([{ name, eta, startJP, endJP, image }]).
// Renvoie les bannières dont la fin NA estimée n'est pas passée, de la plus proche à la plus lointaine,
// avec : naStart / naEnd estimés, live (en cours), event (wiki), servants mis en avant annotés.
export function upcomingBanners(banners, lagDays, todayIso, col, byId, events = []) {
  if (!Number.isFinite(lagDays)) return [];
  const today = todayIso.slice(0, 10);
  const owned = col?.servants || {};
  const wanted = col?.wanted || {};
  // Première bannière JP de chaque servant (pour ceux sans date de sortie connue).
  const firstSeen = new Map();
  for (const b of [...(banners || [])].sort((x, y) => x.startJP.localeCompare(y.startJP))) {
    for (const n of b.servants || []) if (!firstSeen.has(String(n))) firstSeen.set(String(n), b.id);
  }
  // Bannière de lancement : servant pas encore en NA, et bannière qui ouvre sa sortie JP (±1 j).
  const isDebut = (s, b) => !s.naAvailable && (s.releasedJP
    ? Math.abs(daysBetween(s.releasedJP, b.startJP)) <= 1
    : firstSeen.get(String(s.id)) === b.id);
  const out = [];
  for (const b of banners || []) {
    const event = matchEvent(b, events);
    let naStart = addDays(b.startJP, lagDays);
    let naEnd = addDays(b.endJP || b.startJP, lagDays);
    if (event) [naStart, naEnd] = clampToMonth(naStart, naEnd, event.eta);
    if (naEnd < today) continue;
    const servants = (b.servants || []).map((n) => {
      const s = byId.get(String(n));
      return s ? { s, owned: !!owned[String(n)], wanted: !!wanted[String(n)], newNa: !s.naAvailable, debut: isDebut(s, b) } : null;
    }).filter(Boolean).sort((x, y) => y.s.rarity - x.s.rarity); // 5★ en premier
    if (!servants.length) continue;
    const missing = servants.filter((x) => !x.owned);
    out.push({
      ...b, naStart, naEnd, live: naStart <= today, servants, event,
      wanted: missing.some((x) => x.wanted),
      debut: servants.some((x) => x.debut),
      interesting: missing.some((x) => x.wanted || x.s.rarity >= 4),
    });
  }
  return out.sort((a, b) => a.naStart.localeCompare(b.naStart) || a.id.localeCompare(b.id));
}

// Événements de la feuille de route dont le mois annoncé n'est pas passé, dans l'ordre.
export function upcomingEvents(events, todayIso) {
  const month = todayIso.slice(0, 7);
  return (events || []).filter((e) => e.eta && e.eta >= month)
    .sort((a, b) => a.eta.localeCompare(b.eta) || String(a.startJP).localeCompare(String(b.startJP)));
}
