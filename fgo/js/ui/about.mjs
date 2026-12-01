// fgo/js/ui/about.mjs - onglet À propos.
import { h } from './dom.mjs';

export function render(root, ctx) {
  const { t, state } = ctx;
  const date = state.meta.generatedAt ? state.meta.generatedAt.slice(0, 10) : '—';
  const sec = (title, body) => h('section', { class: 'about' }, h('h3', { text: title }), h('p', { text: body }));
  root.append(
    sec(t('about.source'), t('about.sourceBody', {
      servants: state.meta.servantsCount ?? 0, ces: state.meta.cesCount ?? 0, date,
    })),
    h('p', { class: 'about' }, h('a', { href: 'https://atlasacademy.io/', target: '_blank', rel: 'noopener', text: 'atlasacademy.io' })),
    sec(t('about.fategc'), t('about.fategcBody')),
    h('p', { class: 'about', text: t('about.obtainSource') }),
    h('p', { class: 'about', text: t('about.releaseNote', { days: state.meta.naLagDays ?? '—' }) }),
    sec(t('about.privacy'), t('about.privacyBody')),
    sec(t('about.legal'), t('about.fanSite')),
  );
}
