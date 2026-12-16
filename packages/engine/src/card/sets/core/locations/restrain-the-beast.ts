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

const CONFIG = {
  MIN_ATTACK: 4
};

export const restrainTheBeast: LocationBlueprint = {
  id: 'restrain-the-beast',
  kind: CARD_KINDS.LOCATION,
  collectable: true,
  name: 'Restrain the Beast',
  description: dedent /*html*/ `
    When a minion with ${CONFIG.MIN_ATTACK} Attack or more moves to this battlefield, exhaust it.
  `,
  setId: CARD_SETS.CORE,
  rarity: RARITIES.COMMON,
  art: defaultCardArt('locations/restrain-the-beast'),
  speed: CARD_SPEED.SLOW,
  tags: [],
  async onInit(game, card) {
    await card.modifiers.add(
      new WhileOnBattlefieldModifier<LocationCard>('restrain-the-beast', game, card, {
        mixins: [
          new GameEventModifierMixin(game, {
            eventName: GAME_EVENTS.CARD_AFTER_MOVE,
            filter(event) {
              return !!(
                isMinion(event.data.card) &&
                event.data.card.atk >= CONFIG.MIN_ATTACK &&
                event.data.to.position.zone === card.battlefield?.zone
              );
            },
            async handler(event) {
              await event.data.card.exhaust();
            }
          }),
          new AIEvaluationInterceptorMixin(game, {
            key: 'move',
            interceptor(value, { player, minion, space }) {
              if (
                minion.atk < CONFIG.MIN_ATTACK ||
                space.position.zone !== card.battlefield?.zone
              ) {
                return value;
              }
              return evaluateMoveIntoExhaustion(game, player, minion, value);
            }
          })
        ]
      })
    );
  },
  async onPlay() {}
};
