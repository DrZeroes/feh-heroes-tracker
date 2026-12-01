// shared/hub-counts.mjs - jeux du hub + compteur lu dans le localStorage de chaque jeu. Pur.

export const GAMES = [
  { id: 'feh', path: 'feh/', lsKey: 'feh-collection-v1', field: 'owned', ready: true },
  { id: 'fgo', path: 'fgo/', lsKey: 'fgo-collection-v1', field: 'servants', ready: true },
  { id: 'ptcgp', path: 'ptcgp/', lsKey: 'ptcgp-collection-v1', field: 'cards', ready: true },
];

export function ownedCount(raw, field) {
  if (!raw) return null;
  try {
    const section = JSON.parse(raw)?.[field];
    return section && typeof section === 'object' ? Object.keys(section).length : 0;
  } catch {
    return null;
  }
}
