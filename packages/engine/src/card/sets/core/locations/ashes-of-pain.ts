import dedent from 'dedent';
import type { LocationBlueprint } from '../../../card-blueprint';
import { defaultCardArt } from '../../../card-utils';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import { CardAuraModifierMixin } from '../../../../modifier/mixins/aura.mixin';
import type { LocationCard } from '../../../entities/location.entity';
import { WhileOnBattlefieldModifier } from '../../../../modifier/modifiers/while-on-board.modifier';
import { OnScoreModifier } from '../../../../modifier/modifiers/on-score.modifier';
import type { MinionCard } from '../../../entities/minion.entity';
import { AbilityDamage } from '../../../../utils/damage';
import { CardEffectTriggeredEvent } from '../../../card.events';
import { GAME_EVENTS } from '../../../../game/game.events';
import { AIEvaluationInterceptorMixin } from '../../../../ai/ai-evaluation-interceptor.mixin';
import { evaluateDamage } from '../../../../ai/evaluation';

const CONFIG = {
  DAMAGE: 1
};

export const ashesOfPain: LocationBlueprint = {
  id: 'ashes-of-pain',
  kind: CARD_KINDS.LOCATION,
  collectable: true,
  name: 'Ashes of Pain',
  description: dedent /*html*/ `
    Minions at this battlefield have <rt-trigger>On Score</rt-trigger> this takes ${CONFIG.DAMAGE} damage.
  `,
  setId: CARD_SETS.CORE,
  rarity: RARITIES.COMMON,
  art: defaultCardArt('locations/ashes-of-pain'),
  speed: CARD_SPEED.SLOW,
  tags: [],
  async onInit(game, card) {
    await card.modifiers.add(
      new WhileOnBattlefieldModifier<LocationCard>('ashes-of-pain', game, card, {
        mixins: [
          new CardAuraModifierMixin<MinionCard>(game, card, {
            isElligible(candidate) {
              return card.isOnSameBattlefieldAs(candidate);
            },
            getModifiers(candidate) {
              return [
                new OnScoreModifier(game, card, {
                  async handler() {
                    await game.emit(
                      GAME_EVENTS.CARD_EFFECT_TRIGGERED,
                      new CardEffectTriggeredEvent({
                        card,
                        message: 'Ashes of Pain effect triggered'
                      })
                    );
                    await (candidate as MinionCard).takeDamage(
                      card,
                      new AbilityDamage(CONFIG.DAMAGE)
                    );
                  }
                })
              ];
            }
          }),
          new AIEvaluationInterceptorMixin(game, {
            key: 'score',
            interceptor(value, { player, minion }) {
              if (!card.isOnSameBattlefieldAs(minion)) return value;
              return (
                value +
                evaluateDamage(game, player, minion, new AbilityDamage(CONFIG.DAMAGE))
              );
            }
          })
        ]
      })
    );
  },
  async onPlay() {}
};
