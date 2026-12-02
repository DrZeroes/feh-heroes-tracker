// fgo/js/ui/banners.mjs - onglet Bannières à venir : bannières JP décalées à la date NA estimée,
// servants mis en avant annotés (possédé, wishlist, nouveau en NA) pour repérer celles qui intéressent.
import { h, portrait, formatDate, stars } from './dom.mjs';
import { upcomingBanners } from '../banners.mjs';

let cache = null; // banners.json n'est chargé qu'à la première ouverture de l'onglet
async function loadBanners() {
  if (!cache) {
    cache = fetch('data/banners.json').then((r) => (r.ok ? r.json() : null)).catch(() => null)
      .then((j) => j?.banners || null);
  }
  return cache;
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
  x.newNa ? h('span', { class: 'badge badge-jp', text: t('banners.new') }) : null,
  h('span', { class: 'banner-svt-name', text: x.s.name }),
  h('span', { class: 'banner-svt-rar', text: stars(x.s.rarity) }));
}

export function render(root, ctx) {
  const { t, state } = ctx;
  const prefs = state.prefs.banners;
  const lag = state.meta.naLagDays;
  root.append(
    h('p', { class: 'about', text: t('banners.intro', { days: lag ?? '—', months: Number.isFinite(lag) ? Math.round(lag / 30.4) : '—' }) }),
    h('section', { class: 'controls' }, h('label', { class: 'toggle' },
      h('input', {
        type: 'checkbox', checked: prefs.interestingOnly,
        onchange: (e) => { prefs.interestingOnly = e.target.checked; ctx.savePrefs(); ctx.rerender(); },
      }),
      h('span', { text: t('banners.interestingOnly') }))),
  );
  const list = h('div', { class: 'rows' }, h('p', { class: 'grid-count', text: t('banners.loading') }));
  root.append(list);

  loadBanners().then((banners) => {
    if (!banners) { list.replaceChildren(h('p', { class: 'empty', text: t('banners.unavailable') })); return; }
    const all = upcomingBanners(banners, lag, new Date().toISOString(), state.collection, state.byId);
    const shown = prefs.interestingOnly ? all.filter((b) => b.interesting) : all;
    const fmt = (iso) => formatDate(iso, state.lang);
    list.replaceChildren(h('p', { class: 'grid-count', text: t('banners.count', { n: shown.length }) }));
    if (!shown.length) { list.append(h('p', { class: 'empty', text: t('banners.empty') })); return; }
    list.append(...shown.map((b) => h('article', { class: `banner-card${b.wanted ? ' is-wanted' : ''}${b.interesting ? '' : ' is-dull'}` },
      h('div', { class: 'banner-head' },
        h('strong', { class: 'banner-date', text: `≈ ${fmt(b.naStart)} → ${fmt(b.naEnd)}` }),
        b.live ? h('span', { class: 'badge', text: t('banners.live') }) : null,
        b.wanted ? h('span', { class: 'badge ok', text: `★ ${t('banners.wanted')}` }) : null,
        h('span', { class: 'banner-jp', text: t('banners.jpDates', { start: fmt(b.startJP), end: fmt(b.endJP) }) })),
      bannerImage(b),
      b.name ? h('p', { class: 'banner-name', lang: 'ja', text: b.name }) : null,
      h('div', { class: 'banner-svts' }, b.servants.map((x) => servantChip(x, ctx))))));
  });
}
