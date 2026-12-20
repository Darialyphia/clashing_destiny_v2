import { defaultAIMinion } from '../../../../ai/hint-personas';
import dedent from 'dedent';
import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt, formatStatsBuff, isMinion } from '../../../card-utils';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import type { AnyCard } from '../../../entities/card.entity';
import type { MinionCard } from '../../../entities/minion.entity';
import { WhileOnBattlefieldModifier } from '../../../../modifier/modifiers/while-on-board.modifier';
import { GameEventModifierMixin } from '../../../../modifier/mixins/game-event.mixin';
import { UntilEndOfTurnModifierMixin } from '../../../../modifier/mixins/until-end-of-turn.mixin';
import { GAME_EVENTS } from '../../../../game/game.events';
import { CardEffectTriggeredEvent } from '../../../card.events';
import { SimpleStatsBuffModifier } from '../../../../modifier/modifiers/simple-stats-modifier';
import { AIEvaluationInterceptorMixin } from '../../../../ai/ai-evaluation-interceptor.mixin';
import { evaluateReady, evaluateStatBuff } from '../../../../ai/evaluation';
import { FACTION_IDS } from '../../../factions/factions';

const CONFIG = {
  BUFF: { cmd: 0, atk: 2, hp: 0 }
};

export const furiosa: MinionBlueprint = {
  id: 'furiosa',
  name: 'Furiosa',
  description: dedent /*html*/ `
  <rt-location locations="battlefield"></rt-location> <rt-timing>Once per turn</rt-timing> When an ally dies here, ready me and give me ${formatStatsBuff(CONFIG.BUFF)} this turn.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/furiosa'),
  sounds: {
    play: 'sfx_f4_blacksolus_attack_swing',
    attack: 'sfx_f3_aymarahealer_attack_swing',
    dealDamage: 'sfx_f3_aymarahealer_impact',
    takeDamage: 'sfx_f3_aymarahealer_hit',
    death: 'sfx_f3_aymarahealer_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.LEGENDARY,
  manaCost: 6,
  manaSupply: 2,
  level: 3,
  exp: 1,
  factionId: FACTION_IDS.ABYSSIAN,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 3,
  maxHp: 6,
  commandment: 2,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    const isAllyHere = (other: AnyCard) =>
      isMinion(other) &&
      other.isAlly(card) &&
      !other.equals(card) &&
      card.isOnSameBattlefieldAs(other);

    await card.modifiers.add(
      new WhileOnBattlefieldModifier<MinionCard>('furiosa', game, card, {
        mixins: [
          new GameEventModifierMixin(game, {
            // the dying minion is still on the battlefield before it is destroyed
            eventName: GAME_EVENTS.CARD_BEFORE_DESTROY,
            filter: event => card.isAlive && isAllyHere(event.data.card),
            frequencyPerGameTurn: 1,
            async handler() {
              await game.emit(
                GAME_EVENTS.CARD_EFFECT_TRIGGERED,
                new CardEffectTriggeredEvent({
                  card,
                  message: 'Furiosa is enraged.'
                })
              );
              await card.wakeUp();
              await card.modifiers.add(
                new SimpleStatsBuffModifier<MinionCard>('furiosa-buff', game, card, {
                  ...CONFIG.BUFF,
                  mixins: [new UntilEndOfTurnModifierMixin(game)]
                })
              );
            }
          }),
          // losing an ally here is softened by Furiosa acting again
          new AIEvaluationInterceptorMixin(game, {
            key: 'destroy',
            interceptor: (value, { player, target }) =>
              isAllyHere(target)
                ? value +
                  evaluateReady(game, player, card) +
                  evaluateStatBuff(game, player, card, CONFIG.BUFF, {
                    thisTurnOnly: true
                  })
                : value
          })
        ]
      })
    );
  },
  async onPlay() {},
  aiHints: defaultAIMinion
};
