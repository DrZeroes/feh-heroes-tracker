// ptcgp/js/ui/stats-view.mjs - onglet Stats.
import { h } from './dom.mjs';
import { barBlock } from '../../../shared/stats-bars.mjs';
import { completion, copiesSummary, wishlistSummary } from '../stats.mjs';
import { ELEMENT_ORDER, TYPE_ORDER } from '../catalog-view.mjs';
import { RARITY_ORDER } from '../../scripts/lib/normalize.mjs';
import { ownedIds } from '../collection.mjs';
import { collapseReprints } from '../prints.mjs';

export function render(root, ctx) {
  const { t, state } = ctx;
  const owned = ownedIds(state.collection);
  const cards = collapseReprints(state.cards, state.groups); // chaque carte une seule fois
  const total = cards.length;
  const have = cards.filter((c) => owned.has(c.id)).length;
  const gauge = (key, facet, order, label) => barBlock(t(key), completion(cards, owned, facet, order)
    .filter((r) => r.value != null).map((r) => ({ label: label(r.value), owned: r.owned, total: r.total })));
  root.append(
    h('p', { class: 'stats-total', text: t('stats.total', { owned: have, total, pct: total ? Math.round((have * 100) / total) : 0 }) }),
    gauge('stats.bySet', 'set', /* par extension : chaque réimpression compte */ state.sets.map((s) => s.code), (v) => {
      const s = state.setByCode.get(v);
      return s ? `${v} · ${state.lang === 'en' ? s.name.en : s.name.fr}` : v;
    }),
    gauge('stats.byRarity', 'rarity', RARITY_ORDER, (v) => t(`rarity.${v}`)),
    gauge('stats.byElement', 'element', ELEMENT_ORDER, (v) => t(`element.${v}`)),
    gauge('stats.byType', 'type', TYPE_ORDER, (v) => t(`type.${v}`)),
    h('p', { class: 'stats-line', text: t('stats.copiesLine', copiesSummary(state.collection)) }),
    h('p', { class: 'stats-line', text: t('stats.wishlistLine', wishlistSummary(state.collection, owned)) }),
  );
}
