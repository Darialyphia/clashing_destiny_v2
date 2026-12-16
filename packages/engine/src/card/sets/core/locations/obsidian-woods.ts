import dedent from 'dedent';
import type { LocationBlueprint } from '../../../card-blueprint';
import { defaultCardArt, isMinion } from '../../../card-utils';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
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
    When a minion moves here, exhaust it.
  `,
  setId: CARD_SETS.CORE,
  rarity: RARITIES.COMMON,
  art: defaultCardArt('locations/obsidian-woods'),
  speed: CARD_SPEED.SLOW,
  tags: [],
  async onInit(game, card) {
    await card.modifiers.add(
      new WhileOnBattlefieldModifier<LocationCard>('obsidian-woods', game, card, {
        mixins: [
          new GameEventModifierMixin(game, {
            eventName: GAME_EVENTS.CARD_AFTER_MOVE,
            filter: event =>
              isMinion(event.data.card) && event.data.to.position.zone === card.location,
            async handler(event) {
              await event.data.card.exhaust();
            }
          }),
          new AIEvaluationInterceptorMixin(game, {
            key: 'move',
            interceptor(value, { player, minion, space }) {
              if (space.position.zone !== card.location) return value;
              return evaluateMoveIntoExhaustion(game, player, minion, value);
            }
          })
        ]
      })
    );
  },
  async onPlay() {}
};
