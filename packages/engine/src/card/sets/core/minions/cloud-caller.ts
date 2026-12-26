import dedent from 'dedent';
import { evaluateDamage, evaluateDestroy } from '../../../../ai/evaluation';
import { defaultAIMinion, mergeMinionTraits } from '../../../../ai/hint-personas';
import { onEnterTargetTrait, type MinionTargeting } from '../../../../ai/minion-traits';
import { evaluateBestTarget, pickTarget } from '../../../../ai/targeting';
import { OnEnterModifier } from '../../../../modifier/modifiers/on-enter.modifier';
import { isWall } from '../../../../modifier/modifiers/wall.modifier';
import { AbilityDamage } from '../../../../utils/damage';
import type { MinionCard } from '../../../entities/minion.entity';
import type { MinionBlueprint } from '../../../card-blueprint';
import {
  defaultCardArt,
  singleAllyMinionTargetRules,
  singleMinionTargetRules
} from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import { FACTION_IDS } from '../../../factions/factions';

const CONFIG = {
  DAMAGE: 2
};

// a Wall only lasts until the start of the next turn
const WALL_LOSS_MODIFIER = 0.5;

const getStrike = (wall: MinionCard): MinionTargeting => ({
  getCandidates: (game, card) =>
    singleMinionTargetRules.getCandidates(game, card, minion => !minion.equals(wall)),
  evaluate: (game, card, target) =>
    evaluateDamage(game, card.player, target, new AbilityDamage(CONFIG.DAMAGE))
});

// the Wall is picked first: the damage has to be worth it
const sacrifice: MinionTargeting = {
  getCandidates: (game, card) =>
    singleAllyMinionTargetRules.getCandidates(game, card, isWall),
  evaluate: (game, card, wall) => {
    const strike = evaluateBestTarget(game, card, getStrike(wall));
    if (strike <= 0) return strike;
    const loss = evaluateDestroy(game, card.player, wall);
    return strike + (loss < 0 ? loss * WALL_LOSS_MODIFIER : loss);
  }
};

export const cloudCaller: MinionBlueprint = {
  id: 'cloud-caller',
  name: 'Cloud Caller',
  description: dedent /*html*/ `
  <rt-trigger>On Enter</rt-trigger> You may destroy an ally <rt-keyword>Wall</rt-keyword> to deal ${CONFIG.DAMAGE} damage to a minion.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/cloud-caller'),
  sounds: {
    play: 'sfx_summonlegendary',
    attack: 'sfx_neutral_bloodtearalchemist_death',
    dealDamage: 'sfx_neutral_archonspellbinder_attack_impact',
    takeDamage: 'sfx_neutral_archonspellbinder_hit',
    death: 'sfx_neutral_archonspellbinder_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.COMMON,
  manaCost: 3,
  manaSupply: 2,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.VANAR,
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
          if (!singleAllyMinionTargetRules.canPlay(game, card, isWall)) return;

          const wallResult = await singleAllyMinionTargetRules.getTargets({
            game,
            card,
            label: 'You may select a Wall to destroy',
            predicate: isWall,
            canCancel: true,
            timeoutFallback: [],
            aiHints: { shouldPick: pickTarget(sacrifice) }
          });
          if (wallResult.cancelled) return;
          const [wall] = wallResult.result.cards;
          if (!wall) return;

          const targetResult = await singleMinionTargetRules.getTargets({
            game,
            card,
            label: `Select a minion to deal ${CONFIG.DAMAGE} damage to`,
            predicate: minion => !minion.equals(wall),
            canCancel: true,
            timeoutFallback: [],
            aiHints: { shouldPick: pickTarget(getStrike(wall)) }
          });
          if (targetResult.cancelled) return;
          const [target] = targetResult.result.cards;
          if (!target) return;

          await wall.destroy(card);
          await target.takeDamage(card, new AbilityDamage(CONFIG.DAMAGE));
        }
      })
    );
  },
  async onPlay() {},
  aiHints: mergeMinionTraits(
    defaultAIMinion,
    onEnterTargetTrait(sacrifice, { optional: true })
  )
};
