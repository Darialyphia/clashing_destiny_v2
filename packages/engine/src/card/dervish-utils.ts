import type { BoardSpace } from '../board/board-space.entity';
import type { AnyCard } from './entities/card.entity';
import type { MinionCard } from './entities/minion.entity';
import { windDervish } from './sets/core/minions/wind-dervish';

/**
 * summons a ready Wind Dervish for the player of a card, as part of its effect
 */
export const summonDervish = async (card: AnyCard, space: BoardSpace) => {
  const dervish = await card.player.generateCard<MinionCard>(
    windDervish.id,
    card.isFoil,
    card.foilEffectId
  );
  await dervish.playImmediatelyAt(space, { shouldExhaust: false });
};
