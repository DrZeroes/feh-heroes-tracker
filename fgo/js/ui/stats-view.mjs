// fgo/js/ui/stats-view.mjs - onglet Stats (respecte le filtre serveur du catalogue).
import { h } from './dom.mjs';
import { barBlock } from '../../../shared/stats-bars.mjs';
import { ORDERS, labelKey } from '../catalog-view.mjs';
import { COUNTERS, counters, completion, timeline, wishlistSummary, ceSummary } from '../stats.mjs';

export function render(root, ctx) {
  const { t, state } = ctx;
  const col = state.collection;
  const pool = state.prefs.catalogue.naOnly ? state.servants.filter((s) => s.naAvailable) : state.servants;
  const owned = new Set(Object.keys(col.servants));
  const ownedInPool = pool.filter((s) => owned.has(String(s.id))).length;
  const pct = pool.length ? Math.round((ownedInPool * 100) / pool.length) : 0;
  const gauge = (titleKey, facet) => barBlock(t(titleKey), completion(pool, owned, facet, ORDERS[facet])
    .map((r) => ({ label: t(labelKey(facet, r.value)), owned: r.owned, total: r.total })));
  const c = counters(col, state.byId);
  const tl = timeline(col);
  root.append(
    h('p', { class: 'stats-total', text: t('stats.total', { owned: ownedInPool, total: pool.length, pct }) }),
    gauge('stats.byClass', 'classGroup'),
    gauge('stats.byRarity', 'rarity'),
    gauge('stats.byAttribute', 'attribute'),
    gauge('stats.byNpCard', 'npCard'),
    gauge('stats.byObtain', 'obtain'),
    barBlock(t('stats.counters'), COUNTERS.map((k) => ({ label: t(`stats.${k}`), count: c[k] }))),
  );
  if (tl.length) root.append(barBlock(t('stats.timeline'), tl.map((r) => ({ label: r.month, count: r.count }))));
  root.append(
    h('p', { class: 'stats-line', text: t('stats.wishlistLine', wishlistSummary(col, owned)) }),
    h('p', { class: 'stats-line', text: t('stats.cesLine', ceSummary(col, state.ces)) }),
  );
}
