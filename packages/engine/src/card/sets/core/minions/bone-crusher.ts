import dedent from 'dedent';
import type { MinionBlueprint } from '../../../card-blueprint';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import { FACTION_IDS } from '../../../factions/factions';
import {
  cardsInAllyDiscardPile,
  defaultCardArt,
  formatStatsBuff,
  isMinion
} from '../../../card-utils';
import type { MinionCard } from '../../../entities/minion.entity';
import { OnEnterModifier } from '../../../../modifier/modifiers/on-enter.modifier';
import { SimpleStatsBuffModifier } from '../../../../modifier/modifiers/simple-stats-modifier';
import { defaultAIMinion, mergeMinionTraits } from '../../../../ai/hint-personas';
import { onEnterTrait } from '../../../../ai/minion-traits';
import {
  evaluateMinionStatsInHand,
  evaluateMinionSummoned
} from '../../../../ai/evaluation';

const CONFIG = {
  MAX_BANISHED: 3,
  BUFF: { cmd: 0, atk: 1, hp: 1 }
};

export const boneCrusher: MinionBlueprint = {
  id: 'bone-crusher',
  name: 'Bone Crusher',
  description: dedent /*html*/ `
  <rt-trigger>On Enter</rt-trigger> Banish up to ${CONFIG.MAX_BANISHED} minions from your discard pile. I gain ${formatStatsBuff(CONFIG.BUFF)} for each.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/bone-crusher'),
  sounds: {
    play: 'sfx_unit_deploy_3',
    attack: 'sfx_f3_dunecaster_attack_swing',
    dealDamage: 'sfx_f3_dunecaster_impact',
    takeDamage: 'sfx_f3_dunecaster_hit',
    death: 'sfx_f3_dunecaster_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.COMMON,
  manaCost: 5,
  manaSupply: 2,
  level: 2,
  exp: 1,
  factionId: FACTION_IDS.ABYSSIAN,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 2,
  maxHp: 3,
  commandment: 2,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    await card.modifiers.add(
      new OnEnterModifier(game, card, {
        async handler() {
          if (!cardsInAllyDiscardPile.canPlay(game, card, { predicate: isMinion }))
            return;

          const result = await cardsInAllyDiscardPile.getTargets<MinionCard, false>(
            game,
            card,
            {
              player: card.player,
              predicate: isMinion,
              minChoiceCount: 0,
              maxChoiceCount: CONFIG.MAX_BANISHED,
              label: `Choose up to ${CONFIG.MAX_BANISHED} minions to banish`,
              timeoutFallback: [],
              canCancel: false,
              aiHints: {
                // keeps the best minions for the effects bringing them back
                shouldPick: (_game, _player, candidate) =>
                  -evaluateMinionStatsInHand(candidate as MinionCard)
              }
            }
          );
          if (result.cancelled) return;

          const minions = result.result[card.player.id].cards;
          if (!minions.length) return;

          for (const minion of minions) {
            await minion.sendToBanishPile();
          }
          await card.modifiers.add(
            new SimpleStatsBuffModifier<MinionCard>('bone-crusher-buff', game, card, {
              cmd: CONFIG.BUFF.cmd * minions.length,
              atk: CONFIG.BUFF.atk * minions.length,
              hp: CONFIG.BUFF.hp * minions.length
            })
          );
        }
      })
    );
  },
  async onPlay() {},
  aiHints: mergeMinionTraits(
    defaultAIMinion,
    onEnterTrait((_game, card) => {
      const minions = [...card.player.cardManager.discardPile].filter(isMinion);
      const banished = Math.min(minions.length, CONFIG.MAX_BANISHED);
      return evaluateMinionSummoned(card.player, card.player, {
        commandment: CONFIG.BUFF.cmd * banished,
        atk: CONFIG.BUFF.atk * banished,
        maxHp: CONFIG.BUFF.hp * banished
      });
    })
  )
};
