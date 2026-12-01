import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TCGDEX, LIMITLESS, promoCode, tcgdexUrl, limitlessUrl, cardImage, probeCandidates } from './images.mjs';

test('URL TCGdex et Limitless', () => {
  assert.equal(TCGDEX, 'https://assets.tcgdex.net');
  assert.equal(LIMITLESS, 'https://limitlesstcg.nyc3.cdn.digitaloceanspaces.com/pocket');
  assert.equal(promoCode('PROMO-B'), 'P-B');
  assert.equal(promoCode('A1'), 'A1');
  assert.equal(tcgdexUrl('A1', 1, 'fr'), 'https://assets.tcgdex.net/fr/tcgp/A1/001/low.webp');
  assert.equal(limitlessUrl('C1', 217), 'https://limitlesstcg.nyc3.cdn.digitaloceanspaces.com/pocket/C1/C1_217_EN_SM.webp');
});
test('cardImage : selon la source retenue pour l\'extension', () => {
  const card = { set: 'A1', number: 33 };
  assert.equal(cardImage(card, { source: 'tcgdex', set: 'A1' }, 'en'), 'https://assets.tcgdex.net/en/tcgp/A1/033/low.webp');
  assert.equal(cardImage(card, { source: 'tcgdex', set: 'A1' }, 'xx'), 'https://assets.tcgdex.net/en/tcgp/A1/033/low.webp');
  assert.equal(cardImage(card, { source: 'limitless', set: 'A1' }, 'fr'), 'https://limitlesstcg.nyc3.cdn.digitaloceanspaces.com/pocket/A1/A1_033_EN_SM.webp');
  assert.equal(cardImage(card, { source: 'none', set: null }, 'fr'), null);
  assert.equal(cardImage(card, undefined, 'fr'), null);
});
test('probeCandidates : TCGdex (FR) puis Limitless, carte n° 1, codes promo', () => {
  assert.deepEqual(probeCandidates('PROMO-A'), [
    { source: 'tcgdex', set: 'P-A', url: 'https://assets.tcgdex.net/fr/tcgp/P-A/001/low.webp' },
    { source: 'limitless', set: 'P-A', url: 'https://limitlesstcg.nyc3.cdn.digitaloceanspaces.com/pocket/P-A/P-A_001_EN_SM.webp' },
  ]);
});
