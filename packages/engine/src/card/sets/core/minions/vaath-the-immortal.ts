import dedent from 'dedent';
import type { MinionBlueprint } from '../../../card-blueprint';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import { FACTION_IDS } from '../../../factions/factions';
import { defaultCardArt, formatStatsBuff } from '../../../card-utils';
import type { MinionCard } from '../../../entities/minion.entity';
import { LoyaltyModifier } from '../../../../modifier/modifiers/loyalty.modifier';
import { OnEnterModifier } from '../../../../modifier/modifiers/on-enter.modifier';
import { OverwhelmModifier } from '../../../../modifier/modifiers/overwhelm.modifier';
import { UntilEndOfTurnModifierMixin } from '../../../../modifier/mixins/until-end-of-turn.mixin';
import { defaultAIMinion, mergeMinionTraits } from '../../../../ai/hint-personas';
import { onEnterTrait } from '../../../../ai/minion-traits';
import {
  evaluateCommandmentGain,
  hasOverwhelm,
  predictCombat,
  type BattlefieldZone
} from '../../../../ai/evaluation';
import { SimpleStatsBuffModifier } from '../../../../modifier/modifiers/simple-stats-modifier';

const CONFIG = {
  LOYALTY: 2,
  buff: { cmd: 0, atk: 1, hp: 1 }
};

export const vaathTheImmortal: MinionBlueprint = {
  id: 'vaath-the-immortal',
  name: 'Vaath the Immortal',
  description: dedent /*html*/ `
  <rt-keyword>Loyalty ${CONFIG.LOYALTY}</rt-keyword>.
  <rt-trigger>On Enter</rt-trigger> Give your minions ${formatStatsBuff(CONFIG.buff)}, and <rt-keyword>Overwhelm</rt-keyword> this turn.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/vaath-the-immortal'),
  sounds: {
    play: 'sfx_unit_deploy',
    attack: 'sfx_f5_general_attack_swing',
    dealDamage: 'sfx_f5_general_attack_impact',
    takeDamage: 'sfx_f5_general_hit',
    death: 'sfx_neutral_hailstonehowler_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.LEGENDARY,
  manaCost: 8,
  manaSupply: 2,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.MAGMAR,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 6,
  maxHp: 7,
  commandment: 1,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    await card.modifiers.add(
      new LoyaltyModifier<MinionCard>(game, card, { amount: CONFIG.LOYALTY })
    );
    await card.modifiers.add(
      new OnEnterModifier(game, card, {
        async handler() {
          for (const minion of card.player.minions) {
            await minion.modifiers.add(
              new SimpleStatsBuffModifier('vaath-the-immortal', game, card, CONFIG.buff)
            );
            // a minion with Overwhelm already keeps it: the one given here would only add to it
            if (hasOverwhelm(minion)) continue;
            await minion.modifiers.add(
              new OverwhelmModifier(game, card, {
                mixins: [new UntilEndOfTurnModifierMixin(game)]
              })
            );
          }
        }
      })
    );
  },
  async onPlay() {},
  aiHints: mergeMinionTraits(
    defaultAIMinion,
    // the influence the ready allies on a battlefield would overwhelm with their best kill this turn
    onEnterTrait((game, card) =>
      card.player.minionsInBattlefield
        .filter(ally => !ally.isExhausted && !hasOverwhelm(ally))
        .reduce((total, ally) => {
          const zone = ally.location as BattlefieldZone;
          const gains = card.player.enemyMinions
            .filter(enemy => enemy.location === zone && ally.canAttack(enemy))
            .map(enemy => {
              const prediction = predictCombat(ally, enemy);
              if (!prediction.targetDies) return 0;
              return evaluateCommandmentGain(
                game,
                card.player,
                zone,
                prediction.damageToTarget - enemy.remainingHp
              );
            });
          return total + Math.max(0, ...gains);
        }, 0)
    )
  )
};
