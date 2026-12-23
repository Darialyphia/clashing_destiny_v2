import { defaultAIMinion, mergeMinionTraits } from '../../../../ai/hint-personas';
import dedent from 'dedent';
import type { MinionBlueprint } from '../../../card-blueprint';
import {
  defaultCardArt,
  emptyBoardSpaceTargetRules,
  minionTargetRules,
  singleAllyMinionTargetRules
} from '../../../card-utils';
import {
  CARD_SETS,
  CARD_KINDS,
  RARITIES,
  CARD_SPEED,
  CARD_LOCATIONS
} from '../../../card.enums';
import type { MinionCard } from '../../../entities/minion.entity';
import type { AnyCard } from '../../../entities/card.entity';
import type { Game } from '../../../../game/game';
import type { BoardSpace } from '../../../../board/board-space.entity';
import { OnEnterModifier } from '../../../../modifier/modifiers/on-enter.modifier';
import { FACTION_IDS } from '../../../factions/factions';
import { onEnterTargetTrait, type MinionTargeting } from '../../../../ai/minion-traits';
import {
  canStillAct,
  evaluateDestroy,
  isThreatenedOnBattlefield
} from '../../../../ai/evaluation';
import { pickTarget } from '../../../../ai/targeting';

const CONFIG = {
  MAX_REPEATS: 4
};

// "an ally minion" never includes Skywing itself
const isMovableAlly = (card: AnyCard) => (minion: MinionCard) =>
  minion.player.equals(card.player) && !minion.equals(card) && minion.canMove;

const getDestinations = (minion: MinionCard) =>
  minion.player.boardSide.allSpaces.filter(space => minion.canMoveTo(space));

const evaluateExposure = (
  game: Game,
  minion: MinionCard,
  zone: BoardSpace['position']['zone']
) =>
  zone !== CARD_LOCATIONS.BASE && isThreatenedOnBattlefield(minion, zone)
    ? -evaluateDestroy(game, minion.player, minion)
    : 0;

// a minion that cannot act anymore this turn only gains or loses safety by moving
const evaluateMove = (game: Game, minion: MinionCard, space: BoardSpace) =>
  canStillAct(minion)
    ? minion.blueprint.aiHints.shouldMove(game, minion, space)
    : evaluateExposure(game, minion, minion.position!.position.zone) -
      evaluateExposure(game, minion, space.position.zone);

const moveAlly: MinionTargeting = {
  getCandidates: (game, card) =>
    singleAllyMinionTargetRules.getCandidates(game, card, isMovableAlly(card)),
  evaluate: (game, card, target) =>
    Math.max(...getDestinations(target).map(space => evaluateMove(game, target, space)))
};

/**
 * returns whether a minion has been selected to be moved
 */
const selectAndMoveAlly = async (
  game: Game,
  card: MinionCard,
  { isOptional }: { isOptional: boolean }
) => {
  const [fallback] = moveAlly.getCandidates(game, card);
  if (!fallback) return false;

  const minionResult = await minionTargetRules.getTargets({
    game,
    card,
    label: isOptional
      ? 'You may select another ally minion to move'
      : 'Select an ally minion to move',
    predicate: isMovableAlly(card),
    min: isOptional ? 0 : 1,
    max: 1,
    allowRepeat: false,
    canCancel: isOptional,
    timeoutFallback: isOptional ? [] : [fallback],
    aiHints: { shouldPick: pickTarget(moveAlly) }
  });
  if (minionResult.cancelled) return false;
  const [minion] = minionResult.result.cards;
  if (!minion) return false;

  const spaceResult = await emptyBoardSpaceTargetRules.getTargets({
    game,
    card,
    label: `Select a space to move ${minion.blueprint.name} to`,
    predicate: space => space.player.equals(card.player) && minion.canMoveTo(space),
    canCancel: isOptional,
    aiHints: { shouldPick: space => evaluateMove(game, minion, space) }
  });
  if (spaceResult.cancelled) return false;

  await minion.moveToSpace(spaceResult.result.spaces[0]);
  return true;
};

export const skywing: MinionBlueprint = {
  id: 'skywing',
  name: 'Skywing',
  description: dedent /*html*/ `
  <rt-trigger>On Enter</rt-trigger> Move an ally minion. You may repeat this effect up to ${CONFIG.MAX_REPEATS} times.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/skywing'),
  sounds: {
    play: 'sfx_spell_fractalreplication',
    attack: 'sfx_spell_blindscorch',
    dealDamage: 'sfx_f2_lanternfox_attack_impact',
    takeDamage: 'sfx_f2_jadeogre_hit',
    death: 'sfx_f6_draugarlord_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.EPIC,
  manaCost: 6,
  manaSupply: 2,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.NEUTRAL,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 3,
  maxHp: 5,
  commandment: 2,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    await card.modifiers.add(
      new OnEnterModifier(game, card, {
        async handler() {
          for (let i = 0; i <= CONFIG.MAX_REPEATS; i++) {
            const hasMoved = await selectAndMoveAlly(game, card, { isOptional: i > 0 });
            if (!hasMoved) return;
          }
        }
      })
    );
  },
  async onPlay() {},
  aiHints: mergeMinionTraits(
    defaultAIMinion,
    onEnterTargetTrait(moveAlly, { optional: true })
  )
};
