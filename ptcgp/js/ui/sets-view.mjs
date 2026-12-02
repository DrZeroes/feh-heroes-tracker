// ptcgp/js/ui/sets-view.mjs - onglet Extensions : complétion + booster le plus rentable.
import { h } from './dom.mjs';
import { barBlock } from '../../../shared/stats-bars.mjs';
import { boosterStats, setCompletion } from '../boosters.mjs';
import { ownedIds } from '../collection.mjs';

const pct = (a, b) => (b ? Math.round((a * 100) / b) : 0);

export function render(root, ctx) {
  const { t, state } = ctx;
  const owned = ownedIds(state.collection);
  // récentes d'abord, sans date en dernier (tri stable)
  const byDateDesc = [...state.sets].sort((a, b) => (b.releaseDate ?? '').localeCompare(a.releaseDate ?? ''));
  for (const set of byDateDesc) {
    const comp = setCompletion(state.cards, set.code, owned);
    if (!comp.total) continue;
    const block = h('section', { class: 'set-block' },
      h('h3', { text: `${set.code} · ${state.lang === 'en' ? set.name.en : set.name.fr}` }),
      h('p', { class: 'sub', text: `${set.releaseDate ?? ''} · ${comp.owned === comp.total ? t('sets.complete') : t('sets.completion', { owned: comp.owned, total: comp.total, pct: pct(comp.owned, comp.total) })}` }));
    block.append(barBlock(t('stats.byRarity'), comp.byRarity.map((r) => ({ label: t(`rarity.${r.rarity}`), owned: r.owned, total: r.total })), { open: false }));
    const boosters = boosterStats(state.cards, set, owned);
    if (boosters.length > 1 || (boosters[0] && boosters[0].cards)) {
      block.append(h('h4', { text: t('sets.boosters') }));
      if (!set.pullRates) block.append(h('p', { class: 'sub', text: t('sets.noRates') }));
      boosters.forEach((b, i) => {
        const right = b.expectedNew == null ? t('sets.missing', { n: b.missing })
          : t('sets.expected', { n: b.expectedNew.toFixed(2) });
        block.append(h('div', { class: 'booster-row' },
          h('span', { class: set.pullRates && i === 0 && b.missing > 0 ? 'best' : '', text: b.pack }),
          h('span', { text: right }),
          h('span', { class: 'muted', text: b.expectedNew == null ? '' : `${t('sets.missing', { n: b.missing })}${b.pAny == null ? '' : ` · ${t('sets.chance', { pct: Math.round(b.pAny * 100) })}`}` })));
      });
    }
    root.append(block);
  }
}
