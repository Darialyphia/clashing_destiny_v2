import dedent from 'dedent';
import { AIEvaluationInterceptorMixin } from '../../../../ai/ai-evaluation-interceptor.mixin';
import { evaluateReady, isStunned } from '../../../../ai/evaluation';
import { defaultAIMinion } from '../../../../ai/hint-personas';
import { GAME_EVENTS } from '../../../../game/game.events';
import { GameEventModifierMixin } from '../../../../modifier/mixins/game-event.mixin';
import { WhileOnBattlefieldModifier } from '../../../../modifier/modifiers/while-on-board.modifier';
import { CardEffectTriggeredEvent } from '../../../card.events';
import type { MinionCard } from '../../../entities/minion.entity';
import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt, isMinion } from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import { FACTION_IDS } from '../../../factions/factions';

export const freeblade: MinionBlueprint = {
  id: 'freeblade',
  name: 'Freeblade',
  description: dedent /*html*/ `
  <rt-location locations="battlefield"></rt-location> When a <rt-keyword>Stunned</rt-keyword> enemy minion becomes exhausted, ready me.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/freeblade'),
  sounds: {
    play: 'sfx_spell_deathstrikeseal',
    attack: 'sfx_f2_jadeogre_attack_swing',
    dealDamage: 'sfx_f2_jadeogre_attack_impact',
    takeDamage: 'sfx_f2_jadeogre_hit',
    death: 'sfx_f2_jadeogre_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.COMMON,
  manaCost: 4,
  manaSupply: 2,
  level: 2,
  exp: 1,
  factionId: FACTION_IDS.VANAR,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 3,
  maxHp: 3,
  commandment: 2,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    await card.modifiers.add(
      new WhileOnBattlefieldModifier<MinionCard>('freeblade', game, card, {
        mixins: [
          new GameEventModifierMixin(game, {
            eventName: GAME_EVENTS.CARD_EXHAUST,
            filter: event =>
              card.isExhausted &&
              isMinion(event.data.card) &&
              card.isEnemy(event.data.card) &&
              isStunned(event.data.card),
            async handler() {
              await game.emit(
                GAME_EVENTS.CARD_EFFECT_TRIGGERED,
                new CardEffectTriggeredEvent({
                  card,
                  message: 'Freeblade readies itself.'
                })
              );
              await card.wakeUp();
            }
          }),
          // other ways to exhaust a minion (abilities, effects) are not evaluated
          new AIEvaluationInterceptorMixin(game, {
            key: 'attack',
            interceptor: (value, { player, attacker }) =>
              card.isEnemy(attacker) && isStunned(attacker)
                ? value + evaluateReady(game, player, card)
                : value
          }),
          new AIEvaluationInterceptorMixin(game, {
            key: 'score',
            interceptor: (value, { player, minion }) =>
              card.isEnemy(minion) && isStunned(minion)
                ? value + evaluateReady(game, player, card)
                : value
          })
        ]
      })
    );
  },
  async onPlay() {},
  aiHints: defaultAIMinion
};
