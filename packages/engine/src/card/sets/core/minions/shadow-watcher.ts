import { defaultAIMinion, mergeMinionTraits } from '../../../../ai/hint-personas';
import dedent from 'dedent';
import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt, formatStatsBuff, isMinion } from '../../../card-utils';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import type { AnyCard } from '../../../entities/card.entity';
import type { MinionCard } from '../../../entities/minion.entity';
import { WhileOnBoardModifier } from '../../../../modifier/modifiers/while-on-board.modifier';
import { GameEventModifierMixin } from '../../../../modifier/mixins/game-event.mixin';
import { GAME_EVENTS } from '../../../../game/game.events';
import { CardEffectTriggeredEvent } from '../../../card.events';
import { SimpleStatsBuffModifier } from '../../../../modifier/modifiers/simple-stats-modifier';
import { AIEvaluationInterceptorMixin } from '../../../../ai/ai-evaluation-interceptor.mixin';
import { evaluateRecurringEffect, evaluateStatBuff } from '../../../../ai/evaluation';
import { FACTION_IDS } from '../../../factions/factions';

const CONFIG = {
  BUFF: { cmd: 0, atk: 1, hp: 1 }
};

export const shadowWatcher: MinionBlueprint = {
  id: 'shadow-watcher',
  name: 'Shadow Watcher',
  description: dedent /*html*/ `
  When an ally dies, I gain ${formatStatsBuff(CONFIG.BUFF)}.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/shadow-watcher'),
  sounds: {
    play: 'sfx_f4_blacksolus_attack_swing',
    attack: 'sfx_f4_engulfingshadow_attack_swing',
    dealDamage: 'sfx_f4_engulfingshadow_hit',
    takeDamage: 'sfx_f4_engulfingshadow_attack_impact',
    death: 'sfx_f4_engulfingshadow_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.COMMON,
  manaCost: 3,
  manaSupply: 1,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.ABYSSIAN,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 2,
  maxHp: 2,
  commandment: 1,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    const isAllyOfMine = (other: AnyCard) =>
      isMinion(other) && other.isAlly(card) && !other.equals(card);

    await card.modifiers.add(
      new WhileOnBoardModifier<MinionCard>('shadow-watcher', game, card, {
        mixins: [
          new GameEventModifierMixin(game, {
            eventName: GAME_EVENTS.CARD_AFTER_DESTROY,
            filter: event => isAllyOfMine(event.data.card),
            async handler() {
              // scheduling makes sure it doew grow in the middle of an AOE resolving
              await game.inputSystem.schedule(async () => {
                if (!card.isOnBoard) return;
                await game.emit(
                  GAME_EVENTS.CARD_EFFECT_TRIGGERED,
                  new CardEffectTriggeredEvent({
                    card,
                    message: 'Shadow Watcher grows stronger.'
                  })
                );
                await card.modifiers.add(
                  new SimpleStatsBuffModifier('shadow-watcher-buff', game, card, {
                    isUnique: false,
                    ...CONFIG.BUFF
                  })
                );
              });
            }
          }),
          // losing another ally is softened by the stats it gives me
          new AIEvaluationInterceptorMixin(game, {
            key: 'destroy',
            interceptor: (value, { player, target }) =>
              isAllyOfMine(target)
                ? value + evaluateStatBuff(game, player, card, CONFIG.BUFF)
                : value
          })
        ]
      })
    );
  },
  async onPlay() {},
  aiHints: mergeMinionTraits(defaultAIMinion, {
    // it grows every turn an ally dies: about one a turn, while it has allies
    getAbilityThreat: (game, card, base) =>
      card.player.minions.some(ally => !ally.equals(card))
        ? base +
          evaluateRecurringEffect(
            game,
            evaluateStatBuff(game, card.player, card, CONFIG.BUFF)
          )
        : base
  })
};
