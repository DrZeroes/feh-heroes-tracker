// shared/theme.mjs - thème clair/sombre. Fonctions pures + helpers DOM (navigateur seulement).

export function isDark(attr, prefersDark) {
  if (attr === 'dark') return true;
  if (attr === 'light') return false;
  return !!prefersDark;
}
export function nextTheme(attr, prefersDark) {
  return isDark(attr, prefersDark) ? 'light' : 'dark';
}
export function normalizeStoredTheme(v) {
  return v === 'dark' || v === 'light' ? v : null;
}

// --- DOM ---
function systemPrefersDark() {
  return !!(globalThis.matchMedia && globalThis.matchMedia('(prefers-color-scheme: dark)').matches);
}
export function restoreTheme(lsKey) {
  let v = null;
  try { v = localStorage.getItem(lsKey); } catch { /* ignore */ }
  v = normalizeStoredTheme(v);
  if (v) document.documentElement.dataset.theme = v;
}
export function effectiveDark() {
  return isDark(document.documentElement.dataset.theme, systemPrefersDark());
}
export function toggleTheme(lsKey) {
  const next = nextTheme(document.documentElement.dataset.theme, systemPrefersDark());
  document.documentElement.dataset.theme = next;
  try { localStorage.setItem(lsKey, next); } catch { /* ignore */ }
  return next;
}
export function syncThemeButton(btn, t) {
  const dark = effectiveDark();
  btn.textContent = dark ? '☀️' : '🌙';
  const label = t(dark ? 'theme.toLight' : 'theme.toDark');
  btn.setAttribute('aria-label', label);
  btn.title = label;
}
