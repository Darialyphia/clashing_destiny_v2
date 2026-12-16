import { defaultAIMinion, mergeMinionTraits } from '../../../../ai/hint-personas';
import dedent from 'dedent';
import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt, singleEnemyMinionTargetRules } from '../../../card-utils';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import { OnEnterModifier } from '../../../../modifier/modifiers/on-enter.modifier';
import { AbilityDamage } from '../../../../utils/damage';
import { FACTION_IDS } from '../../../factions/factions';
import { onEnterTargetTrait, type MinionTargeting } from '../../../../ai/minion-traits';
import { evaluateDamage } from '../../../../ai/evaluation';
import { pickTarget } from '../../../../ai/targeting';

const strike: MinionTargeting = {
  getCandidates: (game, card) => singleEnemyMinionTargetRules.getCandidates(game, card),
  evaluate: (game, card, target) =>
    evaluateDamage(game, card.player, target, new AbilityDamage(1))
};

export const tutorialSunstoneTemplar: MinionBlueprint = {
  id: 'tutorial-sunstone-templar',
  name: 'Sunstone Templar',
  description: dedent /*html*/ `
  <rt-trigger>On Enter</rt-trigger> Deal 1 damage to an enemy minion.
  `,
  collectable: false,
  setId: CARD_SETS.TUTORIAL,
  art: defaultCardArt('minions/sunriser'),
  sounds: {
    play: 'sfx_ui_booster_packexplode',
    attack: 'sfx_f2_stormkage_attack_swing',
    dealDamage: 'sfx_f2_mage4winds_impact',
    takeDamage: 'sfx_f2_stormkage_hit',
    death: 'sfx_f2_stormkage_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.TOKEN,
  manaCost: 3,
  manaSupply: 2,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.LYONAR,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 2,
  maxHp: 3,
  commandment: 1,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    await card.modifiers.add(
      new OnEnterModifier(game, card, {
        async handler() {
          if (!singleEnemyMinionTargetRules.canPlay(game, card)) return;

          const targetResult = await singleEnemyMinionTargetRules.getTargets({
            game,
            card,
            label: 'Select an enemy minion to damage',
            timeoutFallback: singleEnemyMinionTargetRules.defaultTimeoutFallback(
              game,
              card,
              () => true
            ),
            aiHints: {
              shouldPick: pickTarget(strike)
            }
          });
          if (targetResult.cancelled) return;

          const [target] = targetResult.result.cards;
          if (!target) return;

          await target.takeDamage(card, new AbilityDamage(1));
        }
      })
    );
  },
  async onPlay() {},
  aiHints: mergeMinionTraits(defaultAIMinion, onEnterTargetTrait(strike))
};
