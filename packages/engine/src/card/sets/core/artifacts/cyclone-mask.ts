import type { AbilityBlueprint, ArtifactBlueprint } from '../../../card-blueprint';
import {
  defaultCardArt,
  emptyBoardSpaceTargetRules,
  singleAllyMinionTargetRules,
  singleEnemyMinionTargetRules
} from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import type { ArtifactCard } from '../../../entities/artifact.entity';
import type { MinionCard } from '../../../entities/minion.entity';
import type { BoardSpace } from '../../../../board/board-space.entity';
import type { Game } from '../../../../game/game';
import { FACTION_IDS } from '../../../factions/factions';
import { AI_SCORE } from '../../../../ai/ai-score';
import { artifactPersona } from '../../../../ai/artifact-personas';
import { evaluateForcedRetreat, evaluateMoveByEffect } from '../../../../ai/evaluation';
import { evaluateBestTarget, type CardTargeting } from '../../../../ai/targeting';

const CONFIG = {
  DURABILITY_LOSS: 1
};

// the AI weighed both moves before using the ability: it never cancels because one of them alone is not worth it
const PICK_BONUS = AI_SCORE.MAX / 2;

const isMovable = (minion: MinionCard) => minion.canMove;

// minions always move on their own side
const getDestinations = (minion: MinionCard) =>
  minion.player.boardSide.allSpaces.filter(space => minion.canMoveTo(space));

const evaluateEnemyMove = (
  game: Game,
  card: ArtifactCard,
  enemy: MinionCard,
  space: BoardSpace
) =>
  enemy.isOnBattlefield && space.isInBase
    ? evaluateForcedRetreat(game, card.player, enemy, space)
    : // going where it wants to be saves the enemy an action
      -Math.max(0, evaluateMoveByEffect(game, enemy, space));

const allyMove: CardTargeting<ArtifactCard, MinionCard> = {
  getCandidates: (game, card) =>
    singleAllyMinionTargetRules.getCandidates(game, card, isMovable),
  evaluate: (game, _card, ally) =>
    Math.max(
      ...getDestinations(ally).map(space => evaluateMoveByEffect(game, ally, space))
    )
};

const enemyMove: CardTargeting<ArtifactCard, MinionCard> = {
  getCandidates: (game, card) =>
    singleEnemyMinionTargetRules.getCandidates(game, card, isMovable),
  evaluate: (game, card, enemy) =>
    Math.max(
      ...getDestinations(enemy).map(space => evaluateEnemyMove(game, card, enemy, space))
    )
};

const canUse = (game: Game, card: ArtifactCard) =>
  singleAllyMinionTargetRules.canPlay(game, card, isMovable) &&
  singleEnemyMinionTargetRules.canPlay(game, card, isMovable);

// each move is evaluated on the current board: what one changes for the other is not
const evaluateMoves = (game: Game, card: ArtifactCard) =>
  canUse(game, card)
    ? evaluateBestTarget(game, card, allyMove) + evaluateBestTarget(game, card, enemyMove)
    : AI_SCORE.PASS;

const selectDestination = (
  game: Game,
  card: ArtifactCard,
  minion: MinionCard,
  evaluate: (space: BoardSpace) => number
) =>
  emptyBoardSpaceTargetRules.getTargets({
    game,
    card,
    label: `Select a space to move ${minion.blueprint.name} to`,
    predicate: space => space.player.equals(minion.player) && minion.canMoveTo(space),
    canCancel: true,
    aiHints: { shouldPick: space => PICK_BONUS + evaluate(space) }
  });

const moveAbility: AbilityBlueprint<ArtifactCard, MinionCard> = {
  id: 'cyclone-mask-ability',
  label: 'Move',
  description: `Move an ally minion, then move an enemy minion. This loses ${CONFIG.DURABILITY_LOSS} durability.`,
  manaCost: 1,
  shouldExhaust: true,
  shouldHideTargetArrows: true,
  canUse,
  // everything is chosen before anything moves, so that cancelling costs nothing
  async getTargets(game, card) {
    const ally = await singleAllyMinionTargetRules.getTargets({
      game,
      card,
      label: 'Select an ally minion to move',
      predicate: isMovable,
      timeoutFallback: singleAllyMinionTargetRules.defaultTimeoutFallback(
        game,
        card,
        isMovable
      ),
      canCancel: true,
      aiHints: {
        shouldPick: target =>
          PICK_BONUS + allyMove.evaluate(game, card, target as MinionCard)
      }
    });
    if (ally.cancelled) return { cancelled: true, result: null };
    const [allyMinion] = ally.result.cards;

    const allySpace = await selectDestination(game, card, allyMinion, space =>
      evaluateMoveByEffect(game, allyMinion, space)
    );
    if (allySpace.cancelled) return { cancelled: true, result: null };

    const enemy = await singleEnemyMinionTargetRules.getTargets({
      game,
      card,
      label: 'Select an enemy minion to move',
      predicate: isMovable,
      timeoutFallback: singleEnemyMinionTargetRules.defaultTimeoutFallback(
        game,
        card,
        isMovable
      ),
      canCancel: true,
      aiHints: {
        shouldPick: target =>
          PICK_BONUS + enemyMove.evaluate(game, card, target as MinionCard)
      }
    });
    if (enemy.cancelled) return { cancelled: true, result: null };
    const [enemyMinion] = enemy.result.cards;

    const enemySpace = await selectDestination(game, card, enemyMinion, space =>
      evaluateEnemyMove(game, card, enemyMinion, space)
    );
    if (enemySpace.cancelled) return { cancelled: true, result: null };

    return {
      cancelled: false,
      result: {
        cards: [allyMinion, enemyMinion],
        spaces: [...allySpace.result.spaces, ...enemySpace.result.spaces],
        effect: null
      }
    };
  },
  async onResolve(_game, card, targets) {
    for (const [index, minion] of targets.cards.entries()) {
      const space = targets.spaces[index];
      // what the first move triggers can fill the space of the second
      if (space?.isEmpty) await minion.moveToSpace(space);
    }

    await card.loseDurability(CONFIG.DURABILITY_LOSS);
  },
  aiHints: { shouldUse: evaluateMoves }
};

export const cycloneMask: ArtifactBlueprint = {
  id: 'cycloneMask',
  name: 'Cyclone Mask',
  description: '',
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('artifacts/cyclone-mask'),
  sounds: {
    play: 'sfx_victory_crest'
  },
  kind: CARD_KINDS.ARTIFACT,
  rarity: RARITIES.RARE,
  manaCost: 3,
  manaSupply: 1,
  level: 2,
  exp: 1,
  factionId: FACTION_IDS.SONGHAI,
  durability: 3,
  speed: CARD_SPEED.FAST,
  tags: [],
  shouldHideTargetArrows: true,
  abilities: [moveAbility],
  canPlay: () => true,
  async onInit() {},
  async onPlay() {},
  aiHints: artifactPersona(evaluateMoves)
};
