import dedent from 'dedent';
import type { MinionBlueprint } from '../../../card-blueprint';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import { FACTION_IDS } from '../../../factions/factions';
import {
  defaultCardArt,
  singleAllyMinionTargetRules,
  singleEnemyMinionTargetRules
} from '../../../card-utils';
import { defaultAIMinion, mergeMinionTraits } from '../../../../ai/hint-personas';
import { evaluateDamage, evaluateDestroy } from '../../../../ai/evaluation';
import { onEnterTrait, type MinionTargeting } from '../../../../ai/minion-traits';
import { pickTarget } from '../../../../ai/targeting';
import { OnEnterModifier } from '../../../../modifier/modifiers/on-enter.modifier';
import { AbilityDamage } from '../../../../utils/damage';
import type { MinionCard } from '../../../entities/minion.entity';

const CONFIG = {
  DAMAGE: 3
};

const sacrifice: MinionTargeting = {
  getCandidates: (game, card) =>
    singleAllyMinionTargetRules.getCandidates(game, card, ally => !ally.equals(card)),
  evaluate: (game, card, target) => evaluateDestroy(game, card.player, target)
};

// the enemy is picked first: hitting it has to be worth the cheapest sacrifice
const strike: MinionTargeting = {
  getCandidates: (game, card) =>
    singleEnemyMinionTargetRules.getCandidates(
      game,
      card,
      enemy => enemy.isOnBattlefield
    ),
  evaluate: (game, card, target) =>
    evaluateDamage(game, card.player, target, new AbilityDamage(CONFIG.DAMAGE)) +
    Math.max(
      ...sacrifice
        .getCandidates(game, card)
        .map(ally => sacrifice.evaluate(game, card, ally))
    )
};

export const nightshroud: MinionBlueprint = {
  id: 'nightshroud',
  name: 'Nightshroud',
  description: dedent /*html*/ `
  <rt-trigger>On Enter</rt-trigger> You may destroy an ally minion to deal ${CONFIG.DAMAGE} damage to an enemy minion at a battlefield.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/nightshroud'),
  sounds: {
    play: 'sfx_f4_blacksolus_attack_swing',
    attack: 'sfx_f3_aymarahealer_attack_swing',
    dealDamage: 'sfx_f3_aymarahealer_impact',
    takeDamage: 'sfx_f3_aymarahealer_hit',
    death: 'sfx_f3_aymarahealer_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.EPIC,
  manaCost: 6,
  manaSupply: 2,
  level: 3,
  exp: 1,
  factionId: FACTION_IDS.ABYSSIAN,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 4,
  maxHp: 5,
  commandment: 2,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    await card.modifiers.add(
      new OnEnterModifier(game, card, {
        async handler() {
          const isOtherAlly = (minion: MinionCard) => !minion.equals(card);
          const isAtBattlefield = (minion: MinionCard) => minion.isOnBattlefield;

          if (!singleAllyMinionTargetRules.canPlay(game, card, isOtherAlly)) return;
          if (!singleEnemyMinionTargetRules.canPlay(game, card, isAtBattlefield)) return;

          const enemyResult = await singleEnemyMinionTargetRules.getTargets({
            game,
            card,
            label: `Select an enemy minion to deal ${CONFIG.DAMAGE} damage to`,
            predicate: isAtBattlefield,
            canCancel: true,
            timeoutFallback: [],
            aiHints: { shouldPick: pickTarget(strike) }
          });
          if (enemyResult.cancelled) return;
          const enemy = enemyResult.result.cards[0];
          if (!enemy) return;

          const allyResult = await singleAllyMinionTargetRules.getTargets({
            game,
            card,
            label: 'Select an ally minion to destroy',
            predicate: isOtherAlly,
            canCancel: true,
            timeoutFallback: [],
            // the AI already weighed the sacrifice when it picked the enemy
            aiHints: {
              shouldPick: (candidate, game) => {
                const value = sacrifice.evaluate(game, card, candidate as MinionCard);
                return 1 / (1 + Math.max(0, -value));
              }
            }
          });
          if (allyResult.cancelled) return;
          const ally = allyResult.result.cards[0];
          if (!ally) return;

          await ally.destroy(card);
          await enemy.takeDamage(card, new AbilityDamage(CONFIG.DAMAGE));
        }
      })
    );
  },
  async onPlay() {},
  aiHints: mergeMinionTraits(
    defaultAIMinion,
    onEnterTrait((game, card) => {
      if (sacrifice.getCandidates(game, card).length === 0) return 0;
      const values = strike
        .getCandidates(game, card)
        .map(enemy => strike.evaluate(game, card, enemy));
      return Math.max(0, ...values);
    })
  )
};
