// fgo/scripts/lib/atlas.mjs - téléchargement d'un export statique Atlas Academy. fetch/sleep injectables.

export const ATLAS_BASE = 'https://api.atlasacademy.io/export';
export const DEFAULT_UA = 'mobile-companion/1.0 (+https://github.com/DrZeroes/mobile-companion) fgo catalog updater';
const defaultSleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function fetchExport(path, {
  fetchImpl = globalThis.fetch,
  sleepImpl = defaultSleep,
  pauseMs = 2000,
  maxRetries = 5,
  timeoutMs = 120000,
  userAgent = DEFAULT_UA,
  expect = 'array',
} = {}) {
  const url = /^https?:\/\//.test(path) ? path : `${ATLAS_BASE}/${path}`; // URL absolue acceptée (source hors Atlas)
  let attempt = 0;
  // Échec réseau (fetch ou lecture du corps) : back-off puis retry, ou échec après maxRetries.
  const backOffOrThrow = async (err) => {
    attempt += 1;
    if (attempt > maxRetries) {
      throw new Error(`Atlas network failure on ${path} after ${maxRetries} retries: ${err.message}`);
    }
    await sleepImpl(pauseMs * 2 ** attempt);
  };
  for (;;) {
    let res;
    try {
      res = await fetchImpl(url, {
        headers: { 'User-Agent': userAgent },
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (err) {
      await backOffOrThrow(err);
      continue;
    }
    if (!res.ok) {
      if (res.status === 429 || res.status >= 500) {
        attempt += 1;
        if (attempt > maxRetries) throw new Error(`Atlas HTTP ${res.status} on ${path} after ${maxRetries} retries`);
        await sleepImpl(pauseMs * 2 ** attempt);
        continue;
      }
      throw new Error(`Atlas HTTP ${res.status} on ${path}`);
    }
    let body;
    try {
      body = await res.json();
    } catch (err) {
      await backOffOrThrow(err);
      continue;
    }
    if (expect === 'array' && !Array.isArray(body)) throw new Error(`Atlas unexpected payload on ${path} (not an array)`);
    return body;
  }
}
