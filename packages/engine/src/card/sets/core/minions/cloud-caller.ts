import { targetedAbilityHints } from '../../../../ai/ability-hints';
import { evaluateDamage, evaluateDestroy } from '../../../../ai/evaluation';
import { defaultAIMinion } from '../../../../ai/hint-personas';
import type { MinionTargeting } from '../../../../ai/minion-traits';
import { evaluateBestTarget, pickTarget } from '../../../../ai/targeting';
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
  description: '',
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
  abilities: [
    {
      id: 'cloud-caller-ability',
      label: 'Shatter Wall',
      description: `Destroy an ally <rt-keyword>Wall</rt-keyword> to deal ${CONFIG.DAMAGE} damage to a minion.`,
      manaCost: 0,
      canUse: (game, card) => singleAllyMinionTargetRules.canPlay(game, card, isWall),
      // both are chosen before anything happens, so that cancelling costs nothing
      async getTargets(game, card) {
        const wallResult = await singleAllyMinionTargetRules.getTargets({
          game,
          card,
          label: 'Select a Wall to destroy',
          predicate: isWall,
          canCancel: true,
          timeoutFallback: singleAllyMinionTargetRules.defaultTimeoutFallback(
            game,
            card,
            isWall
          ),
          aiHints: { shouldPick: pickTarget(sacrifice) }
        });
        if (wallResult.cancelled) return { cancelled: true, result: null };
        const [wall] = wallResult.result.cards;

        const isOtherMinion = (minion: MinionCard) => !minion.equals(wall);
        const targetResult = await singleMinionTargetRules.getTargets({
          game,
          card,
          label: `Select a minion to deal ${CONFIG.DAMAGE} damage to`,
          predicate: isOtherMinion,
          canCancel: true,
          timeoutFallback: singleMinionTargetRules.defaultTimeoutFallback(
            game,
            card,
            isOtherMinion
          ),
          aiHints: { shouldPick: pickTarget(getStrike(wall)) }
        });
        if (targetResult.cancelled) return { cancelled: true, result: null };
        const [target] = targetResult.result.cards;

        return {
          cancelled: false,
          result: { cards: [wall, target], spaces: [], effect: null }
        };
      },
      async onResolve(_game, card, targets) {
        const [wall, target] = targets.cards as MinionCard[];
        await wall.destroy(card);
        await target.takeDamage(card, new AbilityDamage(CONFIG.DAMAGE));
      },
      aiHints: targetedAbilityHints(sacrifice)
    }
  ],
  async onInit() {},
  async onPlay() {},
  aiHints: defaultAIMinion
};
