// ptcgp/js/ui/about.mjs - onglet À propos.
import { h } from './dom.mjs';

export function render(root, ctx) {
  const { t, state } = ctx;
  const date = state.meta.generatedAt ? state.meta.generatedAt.slice(0, 10) : '—';
  const sec = (title, body) => h('section', { class: 'about' }, h('h3', { text: title }), h('p', { text: body }));
  root.append(
    sec(t('about.source'), t('about.sourceBody', { cards: state.meta.cardsCount ?? 0, sets: state.meta.setsCount ?? 0, date })),
    h('p', { class: 'about' },
      h('a', { href: 'https://github.com/flibustier/pokemon-tcg-pocket-database', target: '_blank', rel: 'noopener', text: 'flibustier/pokemon-tcg-pocket-database' }),
      ' · ', h('a', { href: 'https://tcgdex.dev/', target: '_blank', rel: 'noopener', text: 'TCGdex' }),
      ' · ', h('a', { href: 'https://pocket.limitlesstcg.com/', target: '_blank', rel: 'noopener', text: 'Limitless TCG' })),
    sec(t('about.sheet'), t('about.sheetBody')),
    sec(t('about.privacy'), t('about.privacyBody')),
    sec(t('about.legal'), t('about.fanSite')),
  );
}
