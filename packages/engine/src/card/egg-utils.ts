import { evaluateMinionSummoned } from '../ai/evaluation';
import { onDestroyedEvaluation } from '../ai/minion-traits';
import type { BoardSpace } from '../board/board-space.entity';
import type { Game } from '../game/game';
import { GAME_EVENTS } from '../game/game.events';
import { GameEventModifierMixin } from '../modifier/mixins/game-event.mixin';
import { HatchModifier } from '../modifier/modifiers/hatch.modifier';
import { OnDeathModifier } from '../modifier/modifiers/on-death.modifier';
import type { Player } from '../player/player.entity';
import type { MinionBlueprint } from './card-blueprint';
import type { AnyCard } from './entities/card.entity';
import type { MinionCard } from './entities/minion.entity';
import { egg } from './sets/core/minions/egg';

/**
 * Eggs: Magmar tokens that hatch into a minion at the start of the next turn (see HatchModifier)
 * kept out of the card files: everything they export is registered as a card
 */

/**
 * what an Egg hatches into, if anything
 */
export const getHatchling = (card: MinionCard) =>
  card.modifiers.get(HatchModifier)?.blueprint ?? null;

/**
 * summons an Egg hatching into a minion, for the source's controller unless told otherwise:
 * at the given space if it is empty, otherwise in the first empty space of the base
 */
export const layEgg = async (
  game: Game,
  source: AnyCard,
  blueprint: MinionBlueprint,
  { player = source.player, space }: { player?: Player; space?: BoardSpace } = {}
) => {
  const destination = space ?? player.boardSide.base.find(space => space.isEmpty);
  if (!destination?.isEmpty) return null;

  const card = await player.generateCard<MinionCard>(
    egg.id,
    source.isFoil,
    source.foilEffectId
  );
  await card.modifiers.add(new HatchModifier(game, source, { blueprint }));
  await card.playImmediatelyAt(destination, { shouldExhaust: false });
  return card;
};

/**
 * the worth for a player of an Egg being laid: the minion hatching out of it, which cannot act before the next turn
 * its On Enter effects are not evaluated
 * an Egg laid in the base needs room there; one laid where a minion died has the space it left
 */
export const evaluateEggLaid = (
  owner: Player,
  player: Player,
  blueprint: { atk: number; commandment: number; maxHp: number },
  { inBase = true }: { inBase?: boolean } = {}
) => {
  if (inBase && !owner.boardSide.base.some(space => space.isEmpty)) return 0;
  return evaluateMinionSummoned(owner, player, blueprint, { exhausted: true });
};

/**
 * On Destroyed: summon an Egg hatching into the minion where it died
 */
export const layEggWhereDestroyedModifier = (
  game: Game,
  card: MinionCard,
  blueprint: MinionBlueprint
) => {
  // the minion has left the board when On Destroyed triggers: where it was, and who controlled it
  let death: { space: BoardSpace; player: Player } | null = null;

  return new OnDeathModifier<MinionCard>(game, card, {
    mixins: [
      new GameEventModifierMixin(game, {
        eventName: GAME_EVENTS.CARD_BEFORE_DESTROY,
        filter: event => event.data.card.equals(card),
        handler: () => {
          death = card.position ? { space: card.position, player: card.player } : null;
        }
      }),
      // losing it is softened by the one hatching next turn
      onDestroyedEvaluation(game, card, player =>
        evaluateEggLaid(card.player, player, blueprint, { inBase: false })
      )
    ],
    async handler() {
      const lastDeath = death;
      death = null;
      if (!lastDeath) return;
      await layEgg(game, card, blueprint, lastDeath);
    }
  });
};
