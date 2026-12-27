import type { CardBlueprint } from '@game/engine/src/card/card-blueprint';
import { CARD_KINDS } from '@game/engine/src/card/card.enums';
import { sprites } from '@/assets';

/** The id PixelSprite needs to show a card, null when it isn't a minion with a sprite. */
export const minionSprite = (card: CardBlueprint | undefined) => {
  if (card?.kind !== CARD_KINDS.MINION) return null;
  const sprite = card.art.default.sprite?.replace('minions/', '');
  return sprite && sprites[`cards/minions/${sprite}`] ? sprite : null;
};
