import { defaultAIMinion, mergeMinionTraits } from '../../../../ai/hint-personas';
import dedent from 'dedent';
import type { MinionBlueprint } from '../../../card-blueprint';
import {
  defaultCardArt,
  isMinion,
  singleAllyMinionTargetRules,
  singleEnemyMinionTargetRules
} from '../../../card-utils';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import { OnMoveModifier } from '../../../../modifier/modifiers/on-move.modifier';
import { AbilityDamage } from '../../../../utils/damage';
import { FACTION_IDS } from '../../../factions/factions';
import { onEngageTrait, type MinionTargeting } from '../../../../ai/minion-traits';
import { evaluateDamage } from '../../../../ai/evaluation';
import { evaluateBestTarget, pickTarget } from '../../../../ai/targeting';
import { OnAttackModifier } from '../../../../modifier/modifiers/on-attack.modifier';

const CONFIG = {
  DAMAGE: 1
};

const pull: MinionTargeting = {
  getCandidates: (game, card) => singleEnemyMinionTargetRules.getCandidates(game, card),
  evaluate: (game, card, target) =>
    evaluateDamage(game, card.player, target, new AbilityDamage(CONFIG.DAMAGE))
};

export const grapnelParadigm: MinionBlueprint = {
  id: 'grapnel-paradigm',
  name: 'Grapnel Paradigm',
  description: dedent /*html*/ `
  <rt-trigger>On Attack</rt-trigger> Wake up another ally here.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/grapnel-paradigm'),
  sounds: {
    play: 'sfx_unit_deploy',
    attack: 'sfx_neutral_sunseer_attack_swing',
    dealDamage: 'sfx_neutral_sunseer_attack_impact',
    takeDamage: 'sfx_neutral_sunseer_hit',
    death: 'sfx_neutral_sunseer_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.RARE,
  manaCost: 4,
  manaSupply: 2,
  level: 2,
  exp: 1,
  factionId: FACTION_IDS.VETRUVIAN,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 3,
  maxHp: 4,
  commandment: 2,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    await card.modifiers.add(
      new OnAttackModifier(game, card, {
        async handler() {
          if (
            !singleAllyMinionTargetRules.canPlay(
              game,
              card,
              c => c.location === card.location
            )
          ) {
            return;
          }

          const result = await singleAllyMinionTargetRules.getTargets({
            game,
            card,
            label: 'Select an ally to wake up',
            aiHints: {
              shouldPick: pickTarget(pull)
            },
            timeoutFallback: singleAllyMinionTargetRules.defaultTimeoutFallback(
              game,
              card,
              c => c.location === card.location
            )
          });
          if (result.cancelled) return;

          const target = result.result.cards[0];
          if (!target) return;

          await target.wakeUp();
        }
      })
    );
  },
  async onPlay() {},
  aiHints: mergeMinionTraits(
    defaultAIMinion,
    onEngageTrait((game, card) => evaluateBestTarget(game, card, pull))
  )
};
