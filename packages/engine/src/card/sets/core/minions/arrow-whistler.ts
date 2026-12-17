import { defaultAIMinion, mergeMinionTraits } from '../../../../ai/hint-personas';
import dedent from 'dedent';
import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt, singleEnemyMinionTargetRules } from '../../../card-utils';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import { ChannelModifier } from '../../../../modifier/modifiers/channel.modifier';
import type { MinionCard } from '../../../entities/minion.entity';
import { AbilityDamage } from '../../../../utils/damage';
import { FACTION_IDS } from '../../../factions/factions';
import { channelTrait, type MinionTargeting } from '../../../../ai/minion-traits';
import { evaluateDamage } from '../../../../ai/evaluation';
import { evaluateBestTarget, pickTarget } from '../../../../ai/targeting';
import { OnEnterModifier } from '../../../../modifier/modifiers/on-enter.modifier';

const CONFIG = {
  DAMAGE: 2
};

const isTarget = (minion: MinionCard) => minion.isOnBattlefield && minion.isExhausted;

const shoot: MinionTargeting = {
  getCandidates: (game, card) =>
    singleEnemyMinionTargetRules.getCandidates(game, card, isTarget),
  evaluate: (game, card, target) =>
    evaluateDamage(game, card.player, target, new AbilityDamage(CONFIG.DAMAGE))
};

export const arrowWhistler: MinionBlueprint = {
  id: 'arrow-whistler',
  name: 'Arrow Whistler',
  description: dedent /*html*/ `
  <rt-keyword>On Enter</rt-keyword>: Deal ${CONFIG.DAMAGE} damage to an exhausted enemy minion at a battlefield.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/arrow-whistler'),
  sounds: {
    play: 'sfx_spell_blindscorch',
    attack: 'sfx_neutral_firespitter_attack_swing',
    dealDamage: 'sfx_neutral_firespitter_attack_impact',
    takeDamage: 'sfx_neutral_firespitter_hit',
    death: 'sfx_neutral_firespitter_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.COMMON,
  manaCost: 4,
  manaSupply: 2,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.NEUTRAL,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 2,
  maxHp: 4,
  commandment: 1,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    await card.modifiers.add(
      new OnEnterModifier(game, card, {
        async handler() {
          const predicate = isTarget;
          if (!singleEnemyMinionTargetRules.canPlay(game, card, predicate)) return;

          const result = await singleEnemyMinionTargetRules.getTargets({
            game,
            card,
            label: `Select an enemy minion  to deal ${CONFIG.DAMAGE} damage to`,
            predicate,
            aiHints: { shouldPick: pickTarget(shoot) },
            timeoutFallback: singleEnemyMinionTargetRules.defaultTimeoutFallback(
              game,
              card,
              predicate
            )
          });
          if (result.cancelled) return;

          const target = result.result.cards[0];
          if (!target) return;
          await target.takeDamage(card, new AbilityDamage(CONFIG.DAMAGE));
        }
      })
    );
  },
  async onPlay() {},
  aiHints: mergeMinionTraits(
    defaultAIMinion,
    channelTrait((game, card) => evaluateBestTarget(game, card, shoot))
  )
};
