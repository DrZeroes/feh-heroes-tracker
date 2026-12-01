// ptcgp/js/ui/dom.mjs - helpers DOM (copie de fgo/js/ui/dom.mjs ; jamais d'innerHTML).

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
