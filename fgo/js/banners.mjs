// fgo/js/banners.mjs - bannières NA à venir, estimées à partir des bannières JP (date JP + décalage NA).
const DAY = 86400000;
export const addDays = (iso, days) => new Date(Date.parse(iso) + days * DAY).toISOString().slice(0, 10);

// banners : [{ id, startJP, endJP, servants:[id] … }] ; col : collection (servants possédés, wanted).
// Renvoie les bannières dont la fin NA estimée n'est pas passée, de la plus proche à la plus lointaine,
// avec pour chacune : naStart / naEnd estimés, live (en cours), et les servants mis en avant annotés.
export function upcomingBanners(banners, lagDays, todayIso, col, byId) {
  if (!Number.isFinite(lagDays)) return [];
  const today = todayIso.slice(0, 10);
  const owned = col?.servants || {};
  const wanted = col?.wanted || {};
  const out = [];
  for (const b of banners || []) {
    const naStart = addDays(b.startJP, lagDays);
    const naEnd = addDays(b.endJP || b.startJP, lagDays);
    if (naEnd < today) continue;
    const servants = (b.servants || []).map((n) => {
      const s = byId.get(String(n));
      return s ? { s, owned: !!owned[String(n)], wanted: !!wanted[String(n)], newNa: !s.naAvailable } : null;
    }).filter(Boolean).sort((x, y) => y.s.rarity - x.s.rarity); // 5★ en premier
    if (!servants.length) continue;
    const missing = servants.filter((x) => !x.owned);
    out.push({
      ...b, naStart, naEnd, live: naStart <= today, servants,
      wanted: missing.some((x) => x.wanted),
      interesting: missing.some((x) => x.wanted || x.s.rarity >= 4),
    });
  }
  return out.sort((a, b) => a.naStart.localeCompare(b.naStart) || a.id.localeCompare(b.id));
}
