import { defaultAIMinion, mergeMinionTraits } from '../../../../ai/hint-personas';
import dedent from 'dedent';
import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt, singleEnemyMinionTargetRules } from '../../../card-utils';
import {
  CARD_SETS,
  CARD_KINDS,
  RARITIES,
  CARD_SPEED,
  CARD_LOCATIONS
} from '../../../card.enums';
import { AbilityDamage } from '../../../../utils/damage';
import { FACTION_IDS } from '../../../factions/factions';
import { OnEnterModifier } from '../../../../modifier/modifiers/on-enter.modifier';
import { OverwhelmModifier } from '../../../../modifier/modifiers/overwhelm.modifier';
import { onEnterTargetTrait, type MinionTargeting } from '../../../../ai/minion-traits';
import { evaluateDamage } from '../../../../ai/evaluation';
import { pickTarget } from '../../../../ai/targeting';

const CONFIG = {
  DAMAGE: 4
};

const strike: MinionTargeting = {
  getCandidates: (game, card) =>
    singleEnemyMinionTargetRules.getCandidates(
      game,
      card,
      minion => minion.location === CARD_LOCATIONS.BASE
    ),
  evaluate: (game, card, target) =>
    evaluateDamage(game, card.player, target, new AbilityDamage(CONFIG.DAMAGE))
};

export const paddo: MinionBlueprint = {
  id: 'paddo',
  name: 'Paddo',
  description: dedent /*html*/ `
  <rt-keyword>Overwhelm</rt-keyword>.
  <rt-trigger>On Enter</rt-trigger> Deal ${CONFIG.DAMAGE} damage to an enemy minion in base.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/paddo'),
  sounds: {
    play: 'sfx_summonlegendary',
    attack: 'sfx_neutral_grimrock_attack_swing',
    dealDamage: 'sfx_f5_unstableleviathan_attack_impact',
    takeDamage: 'sfx_f5_unstableleviathan_hit',
    death: 'sfx_f5_unstableleviathan_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.LEGENDARY,
  manaCost: 7,
  manaSupply: 2,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.NEUTRAL,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 6,
  maxHp: 4,
  commandment: 2,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    await card.modifiers.add(new OverwhelmModifier(game, card));
    await card.modifiers.add(
      new OnEnterModifier(game, card, {
        async handler() {
          const hasTarget = singleEnemyMinionTargetRules.canPlay(
            game,
            card,
            minion => minion.location === CARD_LOCATIONS.BASE
          );
          if (!hasTarget) return;

          const targetResult = await singleEnemyMinionTargetRules.getTargets({
            game,
            card,
            label: `Select an enemy minion to deal ${CONFIG.DAMAGE} damage to`,
            predicate: minion => minion.location === CARD_LOCATIONS.BASE,
            canCancel: false,
            timeoutFallback: [],
            aiHints: {
              shouldPick: pickTarget(strike)
            }
          });

          if (targetResult.cancelled) return;

          const target = targetResult.result.cards[0];
          if (!target) return;
          await target.takeDamage(card, new AbilityDamage(CONFIG.DAMAGE));
        }
      })
    );
  },
  async onPlay() {},
  aiHints: mergeMinionTraits(defaultAIMinion, onEnterTargetTrait(strike))
};
