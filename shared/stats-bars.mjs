// shared/stats-bars.mjs - jauges de stats en barres CSS.
// rows: { label, owned, total } -> complétion (pleine quand owned >= total)
//       { label, count }        -> barre relative au max du bloc

export function blockMax(rows) {
  return Math.max(1, ...rows.map((r) => r.count ?? 0));
}

export function barMetrics(row, max) {
  const isGauge = row.owned != null;
  const ratio = isGauge ? (row.total ? row.owned / row.total : 0) : (row.count ?? 0) / max;
  const pct = Math.max(0, Math.min(100, Math.round(ratio * 100)));
  const done = isGauge && !!row.total && row.owned >= row.total;
  const text = isGauge ? `${row.owned} / ${row.total}` : String(row.count ?? 0);
  return { pct, done, text };
}

// --- DOM ---
export function barBlock(title, rows, { open = true, onToggle } = {}) {
  const b = document.createElement('details');
  b.className = 'stat-block';
  b.open = open;
  if (onToggle) b.addEventListener('toggle', () => onToggle(b.open));
  const h = document.createElement('summary');
  h.textContent = title;
  b.appendChild(h);
  const max = blockMax(rows);
  for (const r of rows) {
    const { pct, done, text } = barMetrics(r, max);
    const row = document.createElement('div');
    row.className = 'bar-row';
    const label = document.createElement('span');
    label.textContent = r.label;
    const bar = document.createElement('div');
    bar.className = 'bar';
    const fill = document.createElement('i');
    fill.style.width = `${pct}%`;
    if (done) fill.classList.add('done');
    bar.appendChild(fill);
    const num = document.createElement('span');
    num.className = 'num';
    num.textContent = text;
    row.append(label, bar, num);
    b.appendChild(row);
  }
  return b;
}
