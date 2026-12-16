import { defaultAIMinion } from '../../../../ai/hint-personas';
import dedent from 'dedent';
import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt, isMinion } from '../../../card-utils';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import { AbilityDamage } from '../../../../utils/damage';
import { WhileOnBattlefieldModifier } from '../../../../modifier/modifiers/while-on-board.modifier';
import { GameEventModifierMixin } from '../../../../modifier/mixins/game-event.mixin';
import { GAME_EVENTS } from '../../../../game/game.events';
import type { MinionCard } from '../../../entities/minion.entity';
import { CardEffectTriggeredEvent } from '../../../card.events';
import { FACTION_IDS } from '../../../factions/factions';
import { AIEvaluationInterceptorMixin } from '../../../../ai/ai-evaluation-interceptor.mixin';
import { evaluateDamage } from '../../../../ai/evaluation';

const CONFIG = {
  DAMAGE: 3
};

export const redSynja: MinionBlueprint = {
  id: 'red-synja',
  name: 'Red Synja',
  description: dedent /*html*/ `
  <rt-location locations="battlefield"></rt-location> When an enemy scores here, deal ${CONFIG.DAMAGE} damage to it.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/red-synja'),
  sounds: {
    play: 'sfx_summonlegendary',
    attack: 'sfx_neutral_redsynja_attack_swing',
    dealDamage: 'sfx_neutral_redsynja_attack_impact',
    takeDamage: 'sfx_neutral_redsynja_hit',
    death: 'sfx_neutral_redsynja_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.EPIC,
  manaCost: 7,
  manaSupply: 1,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.NEUTRAL,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 5,
  maxHp: 6,
  commandment: 3,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    await card.modifiers.add(
      new WhileOnBattlefieldModifier<MinionCard>('red-synja', game, card, {
        mixins: [
          new GameEventModifierMixin(game, {
            eventName: GAME_EVENTS.AFTER_SCORE,
            filter: event =>
              isMinion(event.data.card) &&
              event.data.card.isEnemy(card) &&
              event.data.card.location === card.location,
            async handler(event) {
              await game.emit(
                GAME_EVENTS.CARD_EFFECT_TRIGGERED,
                new CardEffectTriggeredEvent({
                  card,
                  message: 'Red Synja effect triggered!'
                })
              );
              await (event.data.card as MinionCard).takeDamage(
                card,
                new AbilityDamage(CONFIG.DAMAGE)
              );
            }
          }),
          new AIEvaluationInterceptorMixin(game, {
            key: 'score',
            interceptor(value, { player, minion }) {
              if (minion.isAlly(card) || minion.location !== card.location) {
                return value;
              }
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
  async onPlay() {},
  aiHints: defaultAIMinion
};
