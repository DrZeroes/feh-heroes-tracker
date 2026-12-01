// fgo/js/io.mjs - import d'un fichier (natif ou fategc.com) dans la collection FGO. Pur, sans DOM.
import { mergeSections, unknownIds } from '../../shared/collection-io.mjs';
import { migrateFgoCollection } from './collection.mjs';
import { isFategc, fromFategc } from './fategc.mjs';

export function detectFormat(json) {
  if (isFategc(json)) return 'fategc';
  if (json && typeof json === 'object' && !Array.isArray(json)
    && ('servants' in json || 'wanted' in json || 'ces' in json)) return 'native';
  return null;
}

export function planImport(json, current, { merge = false, servantIds = new Set(), ceIds = new Set() } = {}) {
  const format = detectFormat(json);
  if (!format) throw new Error('import.error');
  const cur = migrateFgoCollection(current);
  let next;
  let warnings = [];
  if (format === 'fategc') {
    const r = fromFategc(json, cur);
    warnings = r.warnings;
    next = merge ? { ...mergeSections(cur, r.collection, ['servants']), fategc: r.collection.fategc } : r.collection;
  } else {
    const inc = migrateFgoCollection(json);
    next = merge
      ? { ...mergeSections(cur, inc, ['servants', 'wanted', 'ces']), fategc: inc.fategc ?? cur.fategc }
      : inc;
  }
  next = migrateFgoCollection(next);
  // Les ids servants et CE se chevauchent (ex. 191) : deux vérifications séparées.
  const unknown = unknownIds(next, ['servants', 'wanted'], servantIds).size + unknownIds(next, ['ces'], ceIds).size;
  return { collection: next, warnings, unknown, format };
}
