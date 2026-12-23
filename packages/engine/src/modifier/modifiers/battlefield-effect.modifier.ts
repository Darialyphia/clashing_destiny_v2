import type { LocationCard } from '../../card/entities/location.entity';
import { Modifier } from '../modifier.entity';

/**
 * an effect given to a battlefield by another card
 * its Location carries it so players can read it there, but the effect belongs to the battlefield:
 * it stays there when the Location moves away (see swapBattlefieldEffects)
 */
export class BattlefieldEffectModifier extends Modifier<LocationCard> {}

/**
 * hands the effects of two battlefields over to the Locations they are about to get, for when these are swapped
 */
export const swapBattlefieldEffects = async (a: LocationCard, b: LocationCard) => {
  const effectsOf = (location: LocationCard) =>
    location.modifiers.list.filter(
      modifier => modifier instanceof BattlefieldEffectModifier
    );
  const fromA = effectsOf(a);
  const fromB = effectsOf(b);

  for (const effect of fromA) {
    await a.modifiers.remove(effect);
    await b.modifiers.add(effect);
  }
  for (const effect of fromB) {
    await b.modifiers.remove(effect);
    await a.modifiers.add(effect);
  }
};
