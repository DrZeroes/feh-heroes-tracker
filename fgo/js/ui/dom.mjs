// fgo/js/ui/dom.mjs - petits helpers DOM partagés par les vues FGO (jamais d'innerHTML).

export function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'text') el.textContent = v;
    else if (k === 'dataset') Object.assign(el.dataset, v);
    else if (/^on/i.test(k)) { if (typeof v === 'function') el.addEventListener(k.slice(2), v); } // jamais d'attribut on* texte
    else el.setAttribute(k, v === true ? '' : String(v));
  }
  for (const c of children.flat()) {
    if (c == null || c === false) continue;
    el.append(c instanceof Node ? c : String(c));
  }
  return el;
}

export function portrait(src, alt, fallbackText, cls = 'portrait') {
  const fallback = () => h('div', { class: `fallback ${cls}`, text: fallbackText });
  if (!src) return fallback();
  const img = h('img', { class: cls, loading: 'lazy', alt, src });
  img.addEventListener('error', () => img.replaceWith(fallback()), { once: true });
  return img;
}

export function selectEl(options, value, onChange, attrs = {}) {
  const s = h('select', attrs, options.map((o) => h('option', { value: o.value, text: o.label })));
  s.value = value ?? '';
  s.addEventListener('change', () => onChange(s.value === '' ? null : s.value));
  return s;
}

export function numberInput(value, { min, max, step = 1, label }, onChange) {
  const i = h('input', { type: 'number', class: 'num-in', min, max, step, value, 'aria-label': label });
  i.value = value ?? '';
  i.addEventListener('change', () => onChange(i.value, i));
  return i;
}

const UI_BOUNDS = {
  level: [1, 120, 1], npLevel: [1, 5, 1], bond: [0, 15, 1], hpFou: [0, 3000, 10], atkFou: [0, 3000, 10],
  skill: [1, 10, 1], append: [0, 10, 1], card: [0, 500, 20], ascension: [0, 4, 1], grails: [0, 10, 1],
};
export const boundsOf = (field) => UI_BOUNDS[field] ?? UI_BOUNDS[field.replace(/\d+$/, '')];

export function fieldInput(field, value, labelText, onChange) {
  const [min, max, step] = boundsOf(field);
  return h('label', { class: 'field' }, h('span', { text: labelText }),
    numberInput(value, { min, max, step, label: labelText }, onChange));
}

// Petit bouton « ● » à placer après l'étiquette d'un champ : remplit l'entrée avec une valeur (ex. niveau max).
export function quickFill(label, value, onFill) {
  return h('button', {
    type: 'button', class: 'quick-fill', title: label, 'aria-label': label,
    onclick: (e) => { e.preventDefault(); onFill(value); },
  }, '●');
}

export function pagedGrid(container, items, renderItem, moreLabel, page = 60) {
  const grid = h('div', { class: 'grid' });
  const more = h('button', { type: 'button', class: 'more', text: moreLabel });
  let shown = 0;
  const step = () => {
    const slice = items.slice(shown, shown + page);
    grid.append(...slice.map(renderItem));
    shown += slice.length;
    more.hidden = shown >= items.length;
  };
  more.addEventListener('click', step);
  container.append(grid, more);
  step();
  return grid;
}

export const stars = (n) => (n > 0 ? '★'.repeat(n) : '0★');

// 'YYYY-MM-DD' → date lisible dans la langue courante (month: 'long' + year pour une estimation).
export function formatDate(iso, lang, opts = { day: 'numeric', month: 'long', year: 'numeric' }) {
  if (!iso) return '';
  try { return new Intl.DateTimeFormat(lang, { ...opts, timeZone: 'UTC' }).format(new Date(`${iso}T00:00:00Z`)); } catch { return iso; }
}

// Limit break d'une CE : 0 à 4 (4 = MLB).
export function lbSelect(value, t, onChange) {
  const s = h('select', { class: 'lb-select', 'aria-label': t('ces.lb') },
    [0, 1, 2, 3, 4].map((n) => h('option', { value: String(n), text: n === 4 ? t('ces.lbMax') : t('ces.lbN', { n }) })));
  s.value = String(value ?? 0);
  s.addEventListener('change', () => onChange(Number(s.value)));
  return s;
}
