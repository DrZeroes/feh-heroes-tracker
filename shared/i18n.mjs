// shared/i18n.mjs - résolution de langue, traducteur, fusion de dictionnaires. Pur, sans DOM.

export function resolveLang(stored, navigatorLanguages = [], supported = ['en', 'fr']) {
  if (supported.includes(stored)) return stored;
  for (const l of navigatorLanguages) {
    const base = String(l).toLowerCase().split('-')[0];
    if (supported.includes(base)) return base;
  }
  return supported[0];
}

export function makeTranslator(dicts, lang, fallbackLang = 'en') {
  const primary = dicts[lang] ?? {};
  const fallback = dicts[fallbackLang] ?? {};
  return function t(key, params) {
    let s = primary[key] ?? fallback[key] ?? key;
    if (params) {
      for (const [k, v] of Object.entries(params)) {
        s = s.replaceAll(`{${k}}`, String(v));
      }
    }
    return s;
  };
}

// Fusionne des couches { lang: { key: string } } ; les couches suivantes l'emportent.
export function mergeDicts(...layers) {
  const out = {};
  for (const layer of layers) {
    if (!layer) continue;
    for (const [lang, dict] of Object.entries(layer)) {
      out[lang] = { ...(out[lang] || {}), ...dict };
    }
  }
  return out;
}
