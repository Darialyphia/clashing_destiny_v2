import dedent from 'dedent';
import type { LocationBlueprint } from '../../../card-blueprint';
import { defaultCardArt, isMinion } from '../../../card-utils';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import type { AnyCard } from '../../../entities/card.entity';
import type { LocationCard } from '../../../entities/location.entity';
import { WhileOnBattlefieldModifier } from '../../../../modifier/modifiers/while-on-board.modifier';
import { GAME_EVENTS } from '../../../../game/game.events';
import { GameEventModifierMixin } from '../../../../modifier/mixins/game-event.mixin';
import { AIEvaluationInterceptorMixin } from '../../../../ai/ai-evaluation-interceptor.mixin';
import { evaluateMoveIntoExhaustion } from '../../../../ai/evaluation';

export const obsidianWoods: LocationBlueprint = {
  id: 'obsidian-woods',
  kind: CARD_KINDS.LOCATION,
  collectable: true,
  name: 'Obsidian Woods',
  description: dedent /*html*/ `
    <rt-timing>Once per turn per player</rt-timing> When a minion moves here, exhaust it.
  `,
  setId: CARD_SETS.CORE,
  rarity: RARITIES.COMMON,
  art: defaultCardArt('locations/obsidian-woods'),
  speed: CARD_SPEED.SLOW,
  tags: [],
  async onInit(game, card) {
    // each player has their own use every turn, so their minions are counted separately
    const makeExhaustMixin = (isCounted: (minion: AnyCard) => boolean) =>
      new GameEventModifierMixin<typeof GAME_EVENTS.CARD_AFTER_MOVE, LocationCard>(game, {
        eventName: GAME_EVENTS.CARD_AFTER_MOVE,
        frequencyPerGameTurn: 1,
        // a minion that is already exhausted does not use the effect up
        filter: ({ data: { card: minion, to } }) =>
          isMinion(minion) &&
          isCounted(minion) &&
          !minion.isExhausted &&
          to.position.zone === card.location,
        async handler(event) {
          await event.data.card.exhaust();
        }
      });
    const exhaustAlly = makeExhaustMixin(minion => minion.isAlly(card));
    const exhaustEnemy = makeExhaustMixin(minion => minion.isEnemy(card));

    await card.modifiers.add(
      new WhileOnBattlefieldModifier<LocationCard>('obsidian-woods', game, card, {
        mixins: [
          exhaustAlly,
          exhaustEnemy,
          new AIEvaluationInterceptorMixin(game, {
            key: 'move',
            interceptor(value, { player, minion, space }) {
              if (space.position.zone !== card.location || minion.isExhausted) {
                return value;
              }
              const { isUsedUp } = minion.isAlly(card) ? exhaustAlly : exhaustEnemy;
              return isUsedUp
                ? value
                : evaluateMoveIntoExhaustion(game, player, minion, value);
            }
          })
        ]
      })
    );
  },
  async onPlay() {}
};
