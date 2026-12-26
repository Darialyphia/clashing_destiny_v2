import dedent from 'dedent';
import { evaluateMoveByEffect } from '../../../../ai/evaluation';
import { defaultAIMinion, mergeMinionTraits } from '../../../../ai/hint-personas';
import { onEnterTargetTrait, type MinionTargeting } from '../../../../ai/minion-traits';
import { pickTarget } from '../../../../ai/targeting';
import { OnEnterModifier } from '../../../../modifier/modifiers/on-enter.modifier';
import type { MinionCard } from '../../../entities/minion.entity';
import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt, singleAllyMinionTargetRules } from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import { FACTION_IDS } from '../../../factions/factions';

// in the same base, nothing would change
const isSwappable = (card: MinionCard) => (ally: MinionCard) => {
  if (ally.equals(card)) return false;
  // still in hand: it enters in the base
  if (!card.position) return ally.isOnBattlefield && ally.canMove;
  return card.canSwapPositionWith(ally) && (card.isOnBattlefield || ally.isOnBattlefield);
};

const swapWithAlly: MinionTargeting = {
  getCandidates: (game, card) =>
    singleAllyMinionTargetRules.getCandidates(game, card, isSwappable(card)),
  evaluate: (game, card, target) =>
    evaluateMoveByEffect(game, target, card.position ?? card.player.boardSide.base[0]) +
    evaluateMoveByEffect(game, card, target.position!)
};

export const hearthSister: MinionBlueprint = {
  id: 'hearth-sister',
  name: 'Hearth Sister',
  description: dedent /*html*/ `
  <rt-trigger>On Enter</rt-trigger> You may swap my position with another ally minion.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/hearth-sister'),
  sounds: {
    play: 'sfx_spell_amplification',
    attack: 'sfx_neutral_sunseer_attack_swing',
    dealDamage: 'sfx_neutral_sunseer_attack_impact',
    takeDamage: 'sfx_neutral_sunseer_hit',
    death: 'sfx_neutral_sunseer_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.RARE,
  manaCost: 2,
  manaSupply: 2,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.VANAR,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 2,
  maxHp: 2,
  commandment: 2,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    await card.modifiers.add(
      new OnEnterModifier(game, card, {
        async handler() {
          const predicate = isSwappable(card);
          if (!singleAllyMinionTargetRules.canPlay(game, card, predicate)) return;

          const result = await singleAllyMinionTargetRules.getTargets({
            game,
            card,
            label: 'You may select an ally minion to swap positions with',
            predicate,
            canCancel: true,
            timeoutFallback: [],
            aiHints: { shouldPick: pickTarget(swapWithAlly) }
          });
          if (result.cancelled) return;

          const [ally] = result.result.cards;
          if (!ally) return;
          await card.player.boardSide.swapMinionPositions(card, ally);
        }
      })
    );
  },
  async onPlay() {},
  aiHints: mergeMinionTraits(
    defaultAIMinion,
    onEnterTargetTrait(swapWithAlly, { optional: true })
  )
};
