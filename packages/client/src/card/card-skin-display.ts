import type { CardBlueprint } from '@game/engine/src/card/card-blueprint';
import type { CardSkinId } from '@game/engine/src/card/card-skins';
import { argeonHighmane } from '@game/engine/src/card/sets/core/minions/argeon-highmane';
import { kaleosXaan } from '@game/engine/src/card/sets/core/minions/kaleos-xaan';
import { saberspineTiger } from '@game/engine/src/card/sets/core/minions/saberspine-tiger';

/** How the card skins are presented in the menus: the card they are shown on when there is no other. */
export const CARD_SKIN_DISPLAY: Record<
  CardSkinId,
  { showcase: CardBlueprint }
> = {
  default: { showcase: saberspineTiger },
  'hollow-tree': { showcase: saberspineTiger },
  'crimson-battleground': { showcase: kaleosXaan }
};

/** The cards a skin can be tried on before it is bought: each of its fronts, regular, foil and legendary. */
export const getCardSkinPreviews = (skinId: CardSkinId) => {
  const { showcase } = CARD_SKIN_DISPLAY[skinId];
  return [
    { blueprint: showcase, isFoil: false },
    { blueprint: showcase, isFoil: true },
    { blueprint: argeonHighmane, isFoil: false },
    { blueprint: argeonHighmane, isFoil: true }
  ];
};
