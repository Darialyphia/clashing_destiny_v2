import { defaultAIMinion, mergeMinionTraits } from '../../../../ai/hint-personas';
import dedent from 'dedent';
import type { MinionBlueprint } from '../../../card-blueprint';
import {
  defaultCardArt,
  isMinion,
  singleEnemyMinionTargetRules
} from '../../../card-utils';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import { OnMoveModifier } from '../../../../modifier/modifiers/on-move.modifier';
import { AbilityDamage } from '../../../../utils/damage';
import { FACTION_IDS } from '../../../factions/factions';
import { onEngageTrait, type MinionTargeting } from '../../../../ai/minion-traits';
import { evaluateDamage } from '../../../../ai/evaluation';
import { evaluateBestTarget, pickTarget } from '../../../../ai/targeting';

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
  <rt-trigger>On Engage</rt-trigger> I deal ${CONFIG.DAMAGE} damage to an enemy minion and move it in front of me.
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
  manaCost: 5,
  manaSupply: 2,
  level: 2,
  exp: 1,
  factionId: FACTION_IDS.VETRUVIAN,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 3,
  maxHp: 5,
  commandment: 2,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    await card.modifiers.add(
      new OnMoveModifier(game, card, {
        location: 'battlefield',
        fromlocation: 'base',
        async handler() {
          if (!singleEnemyMinionTargetRules.canPlay(game, card)) return;

          const result = await singleEnemyMinionTargetRules.getTargets({
            game,
            card,
            label: 'Select an enemy minion to pull in front of you',
            aiHints: {
              shouldPick: pickTarget(pull)
            },
            timeoutFallback: singleEnemyMinionTargetRules.defaultTimeoutFallback(
              game,
              card,
              () => true
            )
          });
          if (result.cancelled) return;

          const target = result.result.cards[0];
          if (!target) return;

          await target.takeDamage(card, new AbilityDamage(CONFIG.DAMAGE));
          if (!target.isOnBoard) return;

          const inFront = card.position?.inFront;
          if (!inFront || inFront.card?.equals(target)) return;

          const occupant = inFront.card;
          if (occupant && isMinion(occupant)) {
            // the space is taken by another enemy: they trade places
            await target.player.boardSide.swapMinionPositions(target, occupant);
          } else if (!occupant) {
            await target.moveToSpace(inFront);
          }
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
