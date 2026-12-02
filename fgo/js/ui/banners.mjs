// fgo/js/ui/banners.mjs - onglet Bannières à venir : bannières JP décalées à la date NA estimée,
// servants mis en avant annotés (possédé, wishlist, nouveau en NA) pour repérer celles qui intéressent.
import { h, portrait, formatDate, stars } from './dom.mjs';
import { upcomingBanners, upcomingEvents } from '../banners.mjs';

// banners.json et roadmap.json ne sont chargés qu'à la première ouverture de l'onglet.
const getJson = (url) => fetch(url).then((r) => (r.ok ? r.json() : null)).catch(() => null);
let cache = null;
function loadData() {
  if (!cache) cache = Promise.all([getJson('data/banners.json'), getJson('data/roadmap.json')]);
  return cache;
}
const FOLD_KEY = 'fgo-roadmap-open';
const readOpen = () => { try { return localStorage.getItem(FOLD_KEY) === '1'; } catch { return false; } };
const writeOpen = (v) => { try { localStorage.setItem(FOLD_KEY, v ? '1' : '0'); } catch { /* ignoré */ } };

function roadmapSection(events, ctx) {
  const { t, state } = ctx;
  const month = (ym) => formatDate(`${ym}-01`, state.lang, { month: 'long', year: 'numeric' });
  const box = h('details', { class: 'roadmap', open: readOpen() },
    h('summary', {}, h('strong', { text: t('banners.roadmap', { n: events.length }) })),
    h('ul', { class: 'roadmap-list' }, events.map((e) => h('li', { class: 'roadmap-item' },
      h('span', { class: 'roadmap-eta', text: month(e.eta) }),
      e.image ? h('img', { class: 'roadmap-img', loading: 'lazy', alt: '', src: e.image, referrerpolicy: 'no-referrer', onerror: (ev) => ev.target.remove() }) : null,
      h('a', { class: 'roadmap-name', href: `https://fategrandorder.fandom.com/wiki/${encodeURIComponent(e.page.replace(/ /g, '_'))}`, target: '_blank', rel: 'noopener', text: e.name }),
      e.startJP ? h('span', { class: 'banner-jp', text: t('banners.jpDates', { start: formatDate(e.startJP, state.lang), end: formatDate(e.endJP, state.lang) }) }) : null))),
    h('p', { class: 'banner-name', text: t('banners.roadmapSource') }));
  box.addEventListener('toggle', () => writeOpen(box.open));
  return box;
}

function bannerImage(b) {
  if (!b.image) return null;
  const img = h('img', { class: 'banner-img', loading: 'lazy', alt: b.name, src: b.image, referrerpolicy: 'no-referrer' });
  img.addEventListener('error', () => {
    if (b.imageAlt && img.src !== b.imageAlt) img.src = b.imageAlt; else img.remove();
  });
  return b.link ? h('a', { href: b.link, target: '_blank', rel: 'noopener' }, img) : img;
}

function servantChip(x, ctx) {
  const { t } = ctx;
  const cls = `banner-svt${x.owned ? ' is-owned' : ''}${x.wanted ? ' is-wanted' : ''}`;
  const marks = [x.owned ? '✓' : '', x.wanted ? '★' : ''].join('');
  return h('button', {
    type: 'button', class: cls, onclick: () => ctx.openDetail(x.s.id),
    title: `${x.s.name} ${stars(x.s.rarity)}${x.owned ? ` — ${t('wishlist.owned')}` : ''}${x.wanted ? ` — ${t('banners.wanted')}` : ''}`,
  },
  portrait(x.s.image, x.s.name, x.s.name.slice(0, 2), 'thumb'),
  marks ? h('span', { class: 'banner-mark', text: marks }) : null,
  x.debut ? h('span', { class: 'badge badge-jp', text: t('banners.new') }) : null,
  h('span', { class: 'banner-svt-name', text: x.s.name }),
  h('span', { class: 'banner-svt-rar', text: stars(x.s.rarity) }));
}

export function render(root, ctx) {
  const { t, state } = ctx;
  const prefs = state.prefs.banners;
  const lag = state.meta.naLagDays;
  const intro = h('p', { class: 'about', text: t('banners.intro', { days: lag ?? '—', months: Number.isFinite(lag) ? Math.round(lag / 30.4) : '—' }) });
  const roadmapSlot = h('div');
  root.append(
    intro,
    roadmapSlot,
    h('section', { class: 'controls' }, h('label', { class: 'toggle' },
      h('input', {
        type: 'checkbox', checked: prefs.interestingOnly,
        onchange: (e) => { prefs.interestingOnly = e.target.checked; ctx.savePrefs(); ctx.rerender(); },
      }),
      h('span', { text: t('banners.interestingOnly') })),
    h('label', { class: 'toggle' },
      h('input', {
        type: 'checkbox', checked: prefs.newOnly,
        onchange: (e) => { prefs.newOnly = e.target.checked; ctx.savePrefs(); ctx.rerender(); },
      }),
      h('span', { text: t('banners.newOnly') }))),
  );
  const list = h('div', { class: 'rows' }, h('p', { class: 'grid-count', text: t('banners.loading') }));
  root.append(list);

  loadData().then(([bj, roadmap]) => {
    const banners = bj?.banners;
    if (!banners) { list.replaceChildren(h('p', { class: 'empty', text: t('banners.unavailable') })); return; }
    const now = new Date().toISOString();
    const events = roadmap?.events || [];
    const lagDays = Number.isFinite(roadmap?.lagDays) ? roadmap.lagDays : lag;
    if (Number.isFinite(roadmap?.lagDays)) {
      intro.textContent = t('banners.introWiki', { days: lagDays, n: roadmap.anchors?.length ?? 0 });
    }
    const next = upcomingEvents(events, now);
    if (next.length) roadmapSlot.replaceChildren(roadmapSection(next, ctx));
    const all = upcomingBanners(banners, lagDays, now, state.collection, state.byId, events);
    const shown = all.filter((b) => (!prefs.interestingOnly || b.interesting) && (!prefs.newOnly || b.debut));
    const fmt = (iso) => formatDate(iso, state.lang);
    list.replaceChildren(h('p', { class: 'grid-count', text: t('banners.count', { n: shown.length }) }));
    if (!shown.length) { list.append(h('p', { class: 'empty', text: t('banners.empty') })); return; }
    list.append(...shown.map((b) => h('article', { class: `banner-card${b.wanted ? ' is-wanted' : ''}${b.interesting ? '' : ' is-dull'}` },
      h('div', { class: 'banner-head' },
        h('strong', { class: 'banner-date', text: `≈ ${fmt(b.naStart)} → ${fmt(b.naEnd)}` }),
        b.live ? h('span', { class: 'badge', text: t('banners.live') }) : null,
        b.wanted ? h('span', { class: 'badge ok', text: `★ ${t('banners.wanted')}` }) : null,
        h('span', { class: 'banner-jp', text: t('banners.jpDates', { start: fmt(b.startJP), end: fmt(b.endJP) }) })),
      b.event ? h('p', { class: 'banner-event' }, h('span', { class: 'badge', text: t('banners.event') }), ' ', h('strong', { text: b.event.name }),
        ` — ${t('banners.wikiEta', { month: formatDate(`${b.event.eta}-01`, state.lang, { month: 'long', year: 'numeric' }) })}`) : null,
      bannerImage(b),
      b.name ? h('p', { class: 'banner-name', lang: 'ja', text: b.name }) : null,
      h('div', { class: 'banner-svts' }, b.servants.map((x) => servantChip(x, ctx))))));
  });
}
