// ptcgp/js/images.mjs - URL des images de cartes : TCGdex (FR/EN) sinon Limitless (EN). Pur.
import { PROMO_TAB, pad3 } from '../scripts/lib/normalize.mjs';

export const TCGDEX = 'https://assets.tcgdex.net';
export const LIMITLESS = 'https://limitlesstcg.nyc3.cdn.digitaloceanspaces.com/pocket';

export const promoCode = (code) => PROMO_TAB[code] ?? code;
export const tcgdexUrl = (set, number, lang) => `${TCGDEX}/${lang === 'fr' ? 'fr' : 'en'}/tcgp/${set}/${pad3(number)}/low.webp`;
export const limitlessUrl = (set, number) => `${LIMITLESS}/${set}/${set}_${pad3(number)}_EN_SM.webp`;

export function cardImage(card, setImage, lang) {
  if (setImage?.source === 'tcgdex') return tcgdexUrl(setImage.set, card.number, lang);
  if (setImage?.source === 'limitless') return limitlessUrl(setImage.set, card.number);
  return null;
}

export function probeCandidates(code) {
  const set = promoCode(code);
  return [
    { source: 'tcgdex', set, url: tcgdexUrl(set, 1, 'fr') },
    { source: 'limitless', set, url: limitlessUrl(set, 1) },
  ];
}
