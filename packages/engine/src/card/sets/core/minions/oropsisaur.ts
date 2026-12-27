import dedent from 'dedent';
import type { MinionBlueprint } from '../../../card-blueprint';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import { FACTION_IDS } from '../../../factions/factions';
import { defaultCardArt, formatStatsBuff } from '../../../card-utils';
import { CardEffectTriggeredEvent } from '../../../card.events';
import type { MinionCard } from '../../../entities/minion.entity';
import { GAME_EVENTS } from '../../../../game/game.events';
import { GameEventModifierMixin } from '../../../../modifier/mixins/game-event.mixin';
import { RemoveOnLeaveBoardModifierMixin } from '../../../../modifier/mixins/remove-on-destroyed';
import { SimpleStatsBuffModifier } from '../../../../modifier/modifiers/simple-stats-modifier';
import { WhileOnBoardModifier } from '../../../../modifier/modifiers/while-on-board.modifier';
import { defaultAIMinion, mergeMinionTraits } from '../../../../ai/hint-personas';
import { evaluateRecurringEffect } from '../../../../ai/evaluation';
import { stats } from '../../../../ai/ai-score';

const CONFIG = { buff: { cmd: 0, atk: 1, hp: 2 } };

export const oropsisaur: MinionBlueprint = {
  id: 'oropsisaur',
  name: 'Oropsisaur',
  description: dedent /*html*/ `
  <rt-timing>Start of Turn</rt-timing> I gain ${formatStatsBuff(CONFIG.buff)}.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/oropsisaur'),
  sounds: {
    play: 'sfx_unit_deploy_3',
    attack: 'sfx_neutral_bluetipscorpion_attack_swing',
    dealDamage: 'sfx_neutral_bluetipscorpion_attack_impact',
    takeDamage: 'sfx_neutral_bluetipscorpion_hit',
    death: 'sfx_neutral_bluetipscorpion_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.COMMON,
  manaCost: 4,
  manaSupply: 2,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.MAGMAR,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 2,
  maxHp: 4,
  commandment: 2,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    await card.modifiers.add(
      new WhileOnBoardModifier<MinionCard>('oropsisaur', game, card, {
        mixins: [
          new GameEventModifierMixin(game, {
            eventName: GAME_EVENTS.TURN_START,
            async handler() {
              await game.emit(
                GAME_EVENTS.CARD_EFFECT_TRIGGERED,
                new CardEffectTriggeredEvent({
                  card,
                  message: `Oropsisaur gains ${formatStatsBuff(CONFIG.buff)}.`
                })
              );
              // one modifier stacking every turn, lost with the minion leaving the board
              await card.modifiers.add(
                new SimpleStatsBuffModifier('oropsisaur-growth', game, card, {
                  ...CONFIG.buff,
                  mixins: [new RemoveOnLeaveBoardModifierMixin(game)]
                })
              );
            }
          })
        ]
      })
    );
  },
  async onPlay() {},
  aiHints: mergeMinionTraits(defaultAIMinion, {
    // it grows every turn it stays on the board
    getAbilityThreat: (game, _card, base) =>
      base +
      evaluateRecurringEffect(
        game,
        stats(CONFIG.buff.cmd + CONFIG.buff.atk + CONFIG.buff.hp)
      )
  })
};
