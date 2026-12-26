import type { MinionBlueprint } from './card-blueprint';
import type { AnyCard } from './entities/card.entity';
import type { MinionCard } from './entities/minion.entity';

/**
 * Transforming a minion: another one takes its place
 * kept out of the card files: everything they export is registered as a card
 */

/**
 * replaces a minion with a new one, for whoever controls it: it is not destroyed, and nothing of it remains
 * the new minion is as ready as the one it replaces, unless told to be ready
 * returns it, or null if the minion is not on the board anymore
 */
export const transformMinion = async (
  source: AnyCard,
  target: MinionCard,
  blueprint: MinionBlueprint,
  { ready = false }: { ready?: boolean } = {}
) => {
  const { player, position, isExhausted } = target;
  if (!position) return null;

  // removing from the current location and not putting it anywhere basically removes it from the game
  await target.removeFromCurrentLocation();

  const transformed = await player.generateCard<MinionCard>(
    blueprint.id,
    source.isFoil,
    source.foilEffectId
  );
  await transformed.playImmediatelyAt(position, { shouldExhaust: false });
  if (isExhausted && !ready) {
    await transformed.exhaust();
  }
  return transformed;
};
