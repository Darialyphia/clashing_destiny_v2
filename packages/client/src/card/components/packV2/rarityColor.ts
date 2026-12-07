import { RARITIES, type Rarity } from '@game/engine/src/card/card.enums';

const RARITY_CSS_VAR: Record<Rarity, string> = {
  [RARITIES.TOKEN]: '--rarity-common',
  [RARITIES.BASIC]: '--rarity-common',
  [RARITIES.COMMON]: '--rarity-common',
  [RARITIES.RARE]: '--rarity-rare',
  [RARITIES.EPIC]: '--rarity-epic',
  [RARITIES.LEGENDARY]: '--rarity-legendary'
};

/** The CSS `var(--rarity-*)` of a rarity, for the DOM layer. */
export const rarityCssColor = (rarity: Rarity) =>
  `var(${RARITY_CSS_VAR[rarity]})`;

/** The resolved `--rarity-*` color of a rarity, for the three.js scene. */
export const rarityColor = (rarity: Rarity) =>
  getComputedStyle(document.documentElement)
    .getPropertyValue(RARITY_CSS_VAR[rarity])
    .trim() || '#ffffff';
