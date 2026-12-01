// shared/collection-io.mjs - export / import de collection JSON. Pur + helpers DOM.

export function mergeSections(base, incoming, sections) {
  const out = { ...base };
  for (const s of sections) out[s] = { ...(base[s] || {}), ...(incoming[s] || {}) };
  return out;
}

// Les ids sont des clés JSON → chaînes. catalogIds doit contenir des chaînes.
export function unknownIds(collection, sections, catalogIds) {
  const out = new Set();
  for (const s of sections) {
    for (const id of Object.keys(collection[s] || {})) if (!catalogIds.has(id)) out.add(id);
  }
  return out;
}

export function withUpdated(collection, date = new Date()) {
  return { ...collection, updated: date.toISOString().slice(0, 10) };
}

// --- DOM ---
export function downloadJson(obj, filename) {
  const blob = new Blob([`${JSON.stringify(obj, null, 2)}\n`], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.append(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(a.href);
}
export async function readJsonFile(file) {
  return JSON.parse(await file.text());
}
