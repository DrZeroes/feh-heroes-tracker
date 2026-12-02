// ptcgp/js/io.mjs - import d'un fichier natif et application d'un import du Google Sheet. Pur.
import { mergeSections, unknownIds } from '../../shared/collection-io.mjs';
import { migratePtcgpCollection } from './collection.mjs';

export const isNative = (json) => !!json && typeof json === 'object' && !Array.isArray(json) && ('cards' in json || 'wanted' in json);

export function planImport(json, current, { merge = false, cardIds = new Set() } = {}) {
  if (!isNative(json)) throw new Error('import.error');
  const cur = migratePtcgpCollection(current);
  const inc = migratePtcgpCollection(json);
  const collection = migratePtcgpCollection(merge ? mergeSections(cur, inc, ['cards', 'wanted']) : inc);
  return { collection, unknown: unknownIds(collection, ['cards', 'wanted'], cardIds).size };
}

export function applySheetImport(current, cards, merge) {
  const cur = migratePtcgpCollection(current);
  return migratePtcgpCollection({ ...cur, cards: merge ? { ...cur.cards, ...cards } : { ...cards } });
}
