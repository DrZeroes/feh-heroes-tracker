// fgo/js/ui/ce-detail.mjs - fiche d'une Craft Essence : n°, obtention, effets (base / MLB), et pour une
// CE possédée : limit break, niveau, exemplaires, date d'ajout. Partage le panneau #detail des servants.
import { h, portrait, stars, numberInput, lbSelect } from './dom.mjs';
import { addCe, removeCe, setCe } from '../collection.mjs';
import { ceCard } from './cards.mjs';

let currentId = null;
let dirty = false;
let details = null; // ce-details.json (textes d'effet, grande image), chargé à la première fiche
function loadDetails() {
  if (!details) details = fetch('data/ce-details.json').then((r) => (r.ok ? r.json() : null)).catch(() => null).then((j) => j?.details || {});
  return details;
}

function effectBlock(text, t) {
  if (!text) return h('p', { class: 'sub', text: t('ceDetail.noText') });
  const list = (lines) => h('ul', { class: 'ce-effect' }, lines.map((l) => h('li', { text: l })));
  return h('div', {},
    h('p', { class: 'ce-effect-head', text: t('ceDetail.base') }), list(text.base),
    text.mlb?.length ? h('p', { class: 'ce-effect-head', text: t('ceDetail.mlb') }) : null,
    text.mlb?.length ? list(text.mlb) : null);
}

function draw(ctx, extra) {
  const { t, state } = ctx;
  const body = document.getElementById('detail-body');
  const c = state.ceById.get(currentId);
  if (!c) { body.replaceChildren(); return; }
  const id = currentId;
  const col = () => ctx.state.collection;
  const own = col().ces[id];
  const save = (next) => { dirty = true; ctx.save(next); };
  const redraw = (next) => { save(next); draw(ctx, extra); };
  const lvMax = c.lvMax || 100;

  const parts = [
    h('h2', { text: c.name }),
    h('p', { class: 'sub', text: `#${c.id} · ${stars(c.rarity)}${c.naAvailable ? '' : ` · ${t('card.jpOnly')}`}` }),
    portrait(extra?.imageFull || c.image, c.name, `${c.rarity}★`, 'big ce-art'),
    h('dl', { class: 'info' },
      h('dt', { text: t('detail.number') }), h('dd', { text: `#${c.id}` }),
      h('dt', { text: t('facet.rarity') }), h('dd', { text: stars(c.rarity) }),
      h('dt', { text: t('facet.ceType') }), h('dd', { text: t(`ceType.${c.ceType}`) }),
      h('dt', { text: t('detail.obtain') }), h('dd', { text: c.obtain ? t(`ceObtain.${c.obtain}`) : '—' }),
      h('dt', { text: t('ceDetail.lvMax') }), h('dd', { text: c.lvMax ? String(c.lvMax) : '—' }),
      h('dt', { text: t('ceDetail.effects') }), h('dd', {}, (c.effects || []).length
        ? (c.effects || []).map((e) => h('span', { class: 'ce-tag', text: t(`ceEffect.${e}`) }))
        : '—')),
    h('h3', { text: t('ceDetail.effectText') }),
    extra === undefined ? h('p', { class: 'sub', text: t('banners.loading') }) : effectBlock(extra?.text, t),
    h('label', { class: 'toggle' },
      h('input', {
        type: 'checkbox', checked: !!own,
        onchange: (e) => {
          if (!e.target.checked && !window.confirm(t('ceDetail.confirmRemove', { name: c.name }))) { e.target.checked = true; return; }
          redraw(e.target.checked ? addCe(col(), id) : removeCe(col(), id));
        },
      }),
      h('span', { text: t('detail.owned') })),
  ];

  if (own) {
    const live = () => { const cur = col().ces[id]; if (!cur) draw(ctx, extra); return cur; };
    const date = h('input', { type: 'date', class: 'date-in', value: own.date ?? '', 'aria-label': t('ceDetail.date') });
    date.addEventListener('change', () => { if (live()) save(setCe(col(), id, { date: date.value || null })); });
    const level = numberInput(own.level, { min: 1, max: lvMax, step: 1, label: t('ceDetail.level') }, (v, input) => {
      if (!live()) return;
      const n = Math.round(Number(v));
      const next = setCe(col(), id, { level: v === '' ? null : Math.min(lvMax, Number.isFinite(n) ? n : 1) });
      save(next);
      input.value = next.ces[id].level ?? '';
    });
    const field = (label, input, after = null) => h('label', { class: 'field' }, h('span', {}, label, after ? ' ' : '', after), input);
    parts.push(h('div', { class: 'fields' },
      field(t('ces.lb'), lbSelect(own.lb, t, (n) => { if (live()) save(setCe(col(), id, { lb: n })); })),
      field(t('ceDetail.level'), level, h('button', {
        type: 'button', class: 'quick-fill', title: t('detail.levelMax', { n: lvMax }), text: '●',
        onclick: (e) => { e.preventDefault(); if (live()) { const next = setCe(col(), id, { level: lvMax }); save(next); level.value = next.ces[id].level; } },
      })),
      field(t('ces.copies'), numberInput(own.copies, { min: 1, max: 99, step: 1, label: t('ces.copies') }, (v, input) => {
        if (!live()) return;
        const next = setCe(col(), id, { copies: v });
        save(next);
        input.value = next.ces[id].copies;
      })),
      field(t('ceDetail.date'), date)));
  }
  body.replaceChildren(...parts);
}

export function openCeDetail(id, ctx) {
  currentId = String(id);
  dirty = false;
  draw(ctx, undefined);
  document.getElementById('detail').hidden = false;
  const want = currentId;
  loadDetails().then((d) => { if (currentId === want) draw(ctx, d[want] || null); });
}

export function refreshCeDetail(ctx) {
  if (currentId == null) return;
  const want = currentId;
  loadDetails().then((d) => { if (currentId === want) draw(ctx, d[want] || null); });
}

export function closeCeDetail(ctx, { quiet = false } = {}) {
  const id = currentId;
  document.getElementById('detail').hidden = true;
  currentId = null;
  if (!dirty || quiet) { dirty = false; return; }
  dirty = false;
  if (ctx.state.view === 'ces' && id != null) {
    // L'onglet garde sa pagination : on ne remplace que la carte touchée.
    const c = ctx.state.ceById.get(id);
    for (const el of document.getElementById('view').querySelectorAll(`.card.ce[data-id="${id}"]`)) {
      if (c) el.replaceWith(ceCard(c, ctx)); else el.remove();
    }
    return;
  }
  ctx.rerender();
}
