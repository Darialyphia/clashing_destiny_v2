import type { CardBlueprint } from '@game/engine/src/card/card-blueprint';
import type { FoilEffectId } from '@game/engine/src/card/foil-effects';
import { argeonHighmane } from '@game/engine/src/card/sets/core/minions/argeon-highmane';
import { grandmasterZir } from '@game/engine/src/card/sets/core/minions/grandmaster-zir';
import { kaleosXaan } from '@game/engine/src/card/sets/core/minions/kaleos-xaan';
import { purgatos } from '@game/engine/src/card/sets/core/minions/purgatos';

/** How the foil effects are presented in the menus: their icon, and the card that shows them off best. */
export const FOIL_EFFECT_DISPLAY: Record<
  FoilEffectId,
  { icon: string; color: string; showcase: CardBlueprint }
> = {
  crystal: {
    icon: 'mdi:star-four-points',
    color: 'var(--cyan-3)',
    showcase: grandmasterZir
  },
  storm: {
    icon: 'mdi:lightning-bolt',
    color: 'var(--yellow-4)',
    showcase: kaleosXaan
  },
  blaze: {
    icon: 'mdi:fire',
    color: 'var(--orange-5)',
    showcase: purgatos
  },
  diamond: {
    icon: 'mdi:diamond-stone',
    color: 'var(--pink-3)',
    showcase: argeonHighmane
  }
};
