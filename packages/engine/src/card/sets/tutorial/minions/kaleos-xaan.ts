import { defaultAIMinion, mergeMinionTraits } from '../../../../ai/hint-personas';
import dedent from 'dedent';
import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt, singleEnemyMinionTargetRules } from '../../../card-utils';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import type { MinionCard } from '../../../entities/minion.entity';
import { OnEnterModifier } from '../../../../modifier/modifiers/on-enter.modifier';
import { AbilityDamage } from '../../../../utils/damage';
import { FACTION_IDS } from '../../../factions/factions';
import { onEnterTargetTrait, type MinionTargeting } from '../../../../ai/minion-traits';
import { evaluateDamage } from '../../../../ai/evaluation';
import { pickTarget } from '../../../../ai/targeting';

const isExhaustedMinion = (minion: MinionCard) => minion.isExhausted;

const strike: MinionTargeting = {
  getCandidates: (game, card) =>
    singleEnemyMinionTargetRules.getCandidates(game, card, isExhaustedMinion),
  evaluate: (game, card, target) =>
    evaluateDamage(game, card.player, target, new AbilityDamage(2))
};

export const tutorialKaleosXaan: MinionBlueprint = {
  id: 'tutorial-kaleos-xaan',
  name: 'Kaleos Xaan',
  description: dedent /*html*/ `
  <rt-trigger>On Enter</rt-trigger> Deal 2 damage to an exhausted enemy minion.
  `,
  collectable: false,
  setId: CARD_SETS.TUTORIAL,
  art: defaultCardArt('minions/kaleos-xaan'),
  sounds: {
    play: 'sfx_unit_deploy_1',
    attack: 'sfx_f2general_attack_swing',
    dealDamage: 'sfx_f2general_attack_impact_3',
    takeDamage: 'sfx_f2general_hit_2',
    death: 'sfx_f2general_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.TOKEN,
  manaCost: 7,
  manaSupply: 2,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.SONGHAI,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 5,
  maxHp: 5,
  commandment: 2,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    await card.modifiers.add(
      new OnEnterModifier(game, card, {
        async handler() {
          if (!singleEnemyMinionTargetRules.canPlay(game, card, isExhaustedMinion))
            return;

          const targetResult = await singleEnemyMinionTargetRules.getTargets({
            game,
            card,
            label: 'Select an exhausted enemy minion to damage',
            predicate: isExhaustedMinion,
            timeoutFallback: singleEnemyMinionTargetRules.defaultTimeoutFallback(
              game,
              card,
              isExhaustedMinion
            ),
            aiHints: {
              shouldPick: pickTarget(strike)
            }
          });
          if (targetResult.cancelled) return;

          const [target] = targetResult.result.cards;
          if (!target) return;

          await target.takeDamage(card, new AbilityDamage(2));
        }
      })
    );
  },
  async onPlay() {},
  aiHints: mergeMinionTraits(defaultAIMinion, onEnterTargetTrait(strike))
};
