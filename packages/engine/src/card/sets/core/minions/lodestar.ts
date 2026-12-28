import { defaultAIMinion, mergeMinionTraits } from '../../../../ai/hint-personas';
import dedent from 'dedent';
import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt } from '../../../card-utils';
import {
  CARD_SETS,
  CARD_KINDS,
  RARITIES,
  CARD_SPEED,
  CARD_LOCATIONS
} from '../../../card.enums';
import type { MinionCard } from '../../../entities/minion.entity';
import type { Game } from '../../../../game/game';
import { GAME_EVENTS } from '../../../../game/game.events';
import { GameEventModifierMixin } from '../../../../modifier/mixins/game-event.mixin';
import { OnEnterModifier } from '../../../../modifier/modifiers/on-enter.modifier';
import { WhileOnBaseModifier } from '../../../../modifier/modifiers/while-on-board.modifier';
import { CardEffectTriggeredEvent } from '../../../card.events';
import { FACTION_IDS } from '../../../factions/factions';
import { evaluateDestroy, evaluateRecurringEffect } from '../../../../ai/evaluation';

// the share of an ally's worth gained by bringing it back: it is safe and can engage again, but gives up its position
const RETREAT_VALUE_MODIFIER = 0.2;

const getAlliesToMove = (card: MinionCard) =>
  card.player.minions.filter(minion => minion.isOnBattlefield);

const getRetreatSpace = (minion: MinionCard) =>
  minion.player.boardSide.base.find(space => minion.canMoveTo(space));

const retreatAllies = async (card: MinionCard) => {
  for (const ally of getAlliesToMove(card)) {
    // the effects of the other ones moving may have moved or destroyed it already
    if (!ally.isOnBattlefield || !ally.canMove) continue;
    const destination = getRetreatSpace(ally);
    if (!destination) continue;
    await ally.moveToSpace(destination);
  }
};

/**
 * what triggering the effect once is worth
 */
const evaluateRetreat = (game: Game, card: MinionCard) => {
  const emptySpaces = card.player.boardSide.base.filter(space => space.isEmpty).length;
  // it takes a space in the base itself once played
  const room = Math.max(0, card.isOnBoard ? emptySpaces : emptySpaces - 1);
  return getAlliesToMove(card)
    .filter(ally => !ally.equals(card) && ally.canMove && getRetreatSpace(ally))
    .slice(0, room)
    .reduce(
      (total, ally) =>
        total - evaluateDestroy(game, card.player, ally) * RETREAT_VALUE_MODIFIER,
      0
    );
};

export const lodestar: MinionBlueprint = {
  id: 'lodestar',
  name: 'Lodestar',
  description: dedent /*html*/ `
  <rt-trigger>On Enter</rt-trigger> and \n <rt-location locations="base"></rt-location> <rt-timing>End of turn</rt-timing>: Move all your minions at a battlefield to your base.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/lodestar'),
  sounds: {
    play: 'sfx_summonlegendary',
    attack: 'sfx_neutral_grimrock_attack_swing',
    dealDamage: 'sfx_f5_unstableleviathan_attack_impact',
    takeDamage: 'sfx_f5_unstableleviathan_hit',
    death: 'sfx_f5_unstableleviathan_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.LEGENDARY,
  manaCost: 5,
  manaSupply: 2,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.NEUTRAL,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 2,
  maxHp: 4,
  commandment: 2,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    await card.modifiers.add(
      new OnEnterModifier(game, card, {
        async handler() {
          // it can be played at a battlefield by other effects
          if (card.location !== CARD_LOCATIONS.BASE) return;
          await retreatAllies(card);
        }
      })
    );

    await card.modifiers.add(
      new WhileOnBaseModifier<MinionCard>('lodestar-end-of-turn', game, card, {
        mixins: [
          new GameEventModifierMixin(game, {
            eventName: GAME_EVENTS.TURN_END,
            filter: () => getAlliesToMove(card).length > 0,
            async handler() {
              await game.emit(
                GAME_EVENTS.CARD_EFFECT_TRIGGERED,
                new CardEffectTriggeredEvent({
                  card,
                  message: 'Lodestar moves its allies back to the base.'
                })
              );
              await retreatAllies(card);
            }
          })
        ]
      })
    );
  },
  async onPlay() {},
  // keeping the other minions from engaging while it is in the base is not evaluated
  aiHints: mergeMinionTraits(defaultAIMinion, {
    shouldPlay: (game, card, base) => base + evaluateRetreat(game, card),
    // it triggers every turn it stays in the base
    getAbilityThreat: (game, card, base) =>
      card.location === CARD_LOCATIONS.BASE
        ? base + evaluateRecurringEffect(game, evaluateRetreat(game, card))
        : base,
    shouldMove: (game, card, space, base) => {
      const isActive = card.location === CARD_LOCATIONS.BASE;
      const willBeActive = space.position.zone === CARD_LOCATIONS.BASE;
      if (isActive === willBeActive) return base;
      const value = evaluateRetreat(game, card);
      return willBeActive ? base + value : base - value;
    }
  })
};
