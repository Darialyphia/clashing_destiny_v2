import {
  BATTLEFIELD_ZONES,
  canStillAct,
  evaluateMinionSummoned,
  evaluateMinionsLeaving,
  fromPerspectiveOf,
  getBattlefield
} from '../ai/evaluation';
import { AI_SCORE, stats } from '../ai/ai-score';
import { spellPersona } from '../ai/spell-personas';
import type { BoardSpace } from '../board/board-space.entity';
import type { Game } from '../game/game';
import type { MinionBlueprint, SpellBlueprint } from './card-blueprint';
import { emptyBoardSpaceTargetRules, isMinion } from './card-utils';
import { CARD_LOCATIONS } from './card.enums';
import type { AnyCard } from './entities/card.entity';
import type { MinionCard } from './entities/minion.entity';

/**
 * Walls: Vanar tokens that can be summoned on either side of the board (see WallModifier)
 * kept out of the card files: everything they export is registered as a card
 */

export type WallOptions = {
  wall: MinionBlueprint;
  // whether the Wall does something to the minion in front of it, which makes where it stands matter
  affectsMinionInFront?: boolean;
  // whether what it does is to keep that minion from scoring
  preventsScoringInFront?: boolean;
};

type WallSpellOptions = WallOptions & { count: number };

const getEmptySpaces = (game: Game) =>
  game.boardSystem.boardSpaces.filter(space => space.isEmpty);

// what acting on the minion in front of it is worth to a Wall's owner
const IN_FRONT_VALUE = stats(0.5);

/**
 * the worth of a Wall on a space for the caster: it helps whoever the space belongs to, and does nothing in a base
 */
const evaluateWallAt = (
  card: AnyCard,
  space: BoardSpace,
  { wall, affectsMinionInFront, preventsScoringInFront }: WallOptions
) => {
  if (space.position.zone === CARD_LOCATIONS.BASE) return 0;
  const body = evaluateMinionSummoned(space.player, card.player, wall, {
    thisTurnOnly: true
  });
  const inFront = space.inFront?.card;
  if (!affectsMinionInFront || !inFront || !isMinion(inFront)) return body;
  // the Wall is gone next turn: a minion that already acted loses nothing
  const scoreLost = canStillAct(inFront) ? stats(inFront.commandment) : 0;
  return (
    body +
    fromPerspectiveOf(
      space.player,
      card.player,
      preventsScoringInFront ? scoreLost : IN_FRONT_VALUE
    )
  );
};

/**
 * the worth for the caster of filling a player's side of a battlefield:
 * the minions left in their base cannot go score there anymore
 */
const evaluateBlockedSides = (game: Game, card: AnyCard, spaces: BoardSpace[]) =>
  [card.player, card.player.opponent].reduce((total, player) => {
    const minionsInBase = player.minions.filter(
      minion => minion.location === CARD_LOCATIONS.BASE
    );
    if (!minionsInBase.length) return total;

    return BATTLEFIELD_ZONES.reduce((sideTotal, zone) => {
      const free = getBattlefield(player, zone).spaces.filter(space => space.isEmpty);
      const isBlocked = free.length > 0 && free.every(space => spaces.includes(space));
      return isBlocked
        ? sideTotal + evaluateMinionsLeaving(game, card.player, zone, minionsInBase)
        : sideTotal;
    }, total);
  }, 0);

/**
 * the worth for the caster of summoning Walls on these spaces
 */
export const evaluateWallsAt = (
  game: Game,
  card: AnyCard,
  spaces: BoardSpace[],
  options: WallOptions
) =>
  spaces.reduce((total, space) => total + evaluateWallAt(card, space, options), 0) +
  evaluateBlockedSides(game, card, spaces);

/**
 * summons a Wall for the player whose space it is on
 * returns it, or null if the space was taken
 */
export const summonWall = async (
  card: AnyCard,
  wall: MinionBlueprint,
  space: BoardSpace
) => {
  if (!space.isEmpty) return null;
  const summoned = await space.player.generateCard<MinionCard>(
    wall.id,
    card.isFoil,
    card.foilEffectId
  );
  await summoned.playImmediatelyAt(space, { shouldExhaust: false });
  return summoned;
};

/**
 * the worth of the best way to place the Walls left, once some spaces are picked
 */
const evaluateBestPlacement = (
  game: Game,
  card: AnyCard,
  options: WallSpellOptions,
  picked: BoardSpace[] = []
): number => {
  const candidates =
    picked.length < options.count
      ? getEmptySpaces(game).filter(space => !picked.includes(space))
      : [];
  if (!candidates.length) {
    return evaluateWallsAt(game, card, picked, options);
  }
  return Math.max(
    ...candidates.map(space =>
      evaluateBestPlacement(game, card, options, [...picked, space])
    )
  );
};

/**
 * a spell summoning Walls on any empty spaces of the board
 * a Wall belongs to the player whose space it is on: on an enemy space, it takes room from the opponent's minions
 */
export const wallSpell = (options: WallSpellOptions) =>
  ({
    canPlay: game => emptyBoardSpaceTargetRules.canPlay(game),
    getTargets: (game, card) =>
      emptyBoardSpaceTargetRules.getTargets({
        game,
        card,
        count: options.count,
        label: `Select ${options.count} spaces. A Wall on an enemy space belongs to your opponent.`,
        canCancel: true,
        aiHints: {
          shouldPick: (space, _game, _player, ctx) =>
            evaluateBestPlacement(game, card, options, [...ctx.selectedSpaces, space])
        }
      }),
    async onPlay(_game, card, targets) {
      for (const space of targets.spaces) {
        await summonWall(card, options.wall, space);
      }
    },
    aiHints: spellPersona((game, card) =>
      getEmptySpaces(game).length
        ? evaluateBestPlacement(game, card, options)
        : AI_SCORE.PASS
    )
  }) satisfies Pick<SpellBlueprint, 'canPlay' | 'getTargets' | 'onPlay' | 'aiHints'>;
