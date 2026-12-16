import { defaultAIMinion, mergeMinionTraits } from '../../../../ai/hint-personas';
import { healOnEnterTrait } from '../../../../ai/minion-traits';
import { pickHealTarget } from '../../../../ai/pick-hints';
import dedent from 'dedent';
import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt, singleMinionTargetRules } from '../../../card-utils';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import { OnEnterModifier } from '../../../../modifier/modifiers/on-enter.modifier';
import { FACTION_IDS } from '../../../factions/factions';
import { evaluateBestHeal } from '../../../../ai/evaluation';

const CONFIG = {
  HEAL: 2
};

export const healingMystic: MinionBlueprint = {
  id: 'healing-mystic',
  name: 'Healing Mystic',
  description: dedent /*html*/ `
  <rt-trigger>On Enter</rt-trigger> You may heal a minion for ${CONFIG.HEAL}.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/healing-mystic'),
  sounds: {
    play: 'sfx_unit_deploy_3',
    attack: 'sfx_f6_voiceofthewind_attack_swing',
    dealDamage: 'sfx_neutral_spelljammer_attack_impact',
    takeDamage: 'sfx_neutral_spelljammer_hit',
    death: 'sfx_neutral_spelljammer_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.COMMON,
  manaCost: 2,
  manaSupply: 2,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.NEUTRAL,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 1,
  maxHp: 2,
  commandment: 2,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    await card.modifiers.add(
      new OnEnterModifier(game, card, {
        async handler() {
          const hasTarget = singleMinionTargetRules.canPlay(game, card);
          if (!hasTarget) return;

          const targetResult = await singleMinionTargetRules.getTargets({
            game,
            card,
            canCancel: true,
            label: 'Select a minion to heal',
            timeoutFallback: singleMinionTargetRules.defaultTimeoutFallback(
              game,
              card,
              m => m.isAlly(card)
            ),
            aiHints: {
              shouldPick: pickHealTarget(CONFIG.HEAL)
            }
          });
          if (targetResult.cancelled) return;
          const target = targetResult.result.cards[0];
          if (target) {
            await target.heal(CONFIG.HEAL);
          }
        }
      })
    );
  },
  async onPlay() {},
  aiHints: mergeMinionTraits(defaultAIMinion, {
    shouldPlay: (game, card, base) =>
      base + evaluateBestHeal(game, card.player, CONFIG.HEAL)
  })
};
