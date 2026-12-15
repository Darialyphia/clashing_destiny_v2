import { assets } from '@/assets';
import { RARITIES, type Rarity } from '@game/engine/src/card/card.enums';
import {
  DEFAULT_CARD_SKIN,
  getCardSkin
} from '@game/engine/src/card/card-skins';

/** The images of a card skin, named `<id><suffix>.png` in `assets/ui/card/v3/templates`. */
const TEMPLATE_SUFFIXES = {
  front: '',
  foil: '-foil',
  legendary: '-legendary',
  legendaryFoil: '-legendary-foil',
  small: '-small',
  deck: '-deck'
} as const;

export type CardSkinTemplate = keyof typeof TEMPLATE_SUFFIXES;

const templateKey = (skinId: string, template: CardSkinTemplate) =>
  `ui/card/v3/templates/${skinId}${TEMPLATE_SUFFIXES[template]}`;

/** The asset key of an image of a skin, the one of the default skin when the skin or the image does not exist. */
export const getCardSkinAssetKey = (
  skinId: string | null | undefined,
  template: CardSkinTemplate
) => {
  const key = templateKey(getCardSkin(skinId).id, template);
  return assets[key] ? key : templateKey(DEFAULT_CARD_SKIN.id, template);
};

/** Which image is behind a normal sized card. */
export const getCardFrontTemplate = ({
  rarity,
  isFoil
}: {
  rarity: Rarity;
  isFoil: boolean;
}): CardSkinTemplate => {
  if (rarity === RARITIES.LEGENDARY)
    return isFoil ? 'legendaryFoil' : 'legendary';
  return isFoil ? 'foil' : 'front';
};

export const DECK_INVALID_ASSET_KEY = 'ui/card/v3/templates/deck-invalid';
