import type { BoardSpace } from '@game/engine/src/board/board-space.entity';
import type { AnyCard } from '@game/engine/src/card/entities/card.entity';
import type { SerializedInput } from '@game/engine/src/input/input-system';
import type {
  TutorialContext,
  TutorialStepValidationResult
} from '@game/engine/src/tutorial/v2/tutorial';
import { waitFor, type Nullable } from '@game/shared';
import {
  GAME_PHASES,
  INTERACTION_STATES
} from '@game/engine/src/game/game.enums';
import { GAME_EVENTS } from '@game/engine/src/game/game.events';
import { CARD_LOCATIONS } from '@game/engine/src/card/card.enums';
import type { MinionCard } from '@game/engine/src/card/entities/minion.entity';
import {
  getInfluenceWhenTurnEnded,
  type BattlefieldZone
} from '@game/engine/src/tutorial/v2/tutorial-goals';
// the rule-based opponent of the skirmishes
export {
  startTutorialAi,
  TUTORIAL_AI_PROFILES,
  type TutorialAiProfile
} from '@game/engine/src/tutorial/v2/tutorial-ai';

// the AI of the real game, for a whole match
export { startMatchAi } from '@game/engine/src/tutorial/v2/match-ai';

// the goal checks for solveCondition and failedCondition live in the engine, next to the tutorial
export {
  startGoal,
  hasMoreInfluenceWhenTurnEnded,
  isCardDestroyed,
  hasLostGame,
  hasRunOutOfTurns,
  type BattlefieldZone
} from '@game/engine/src/tutorial/v2/tutorial-goals';

// The device is used with a finger: there is nothing to hover with, a card is read by holding it.
// The missions are also run without a browser
export const isTouchDevice =
  globalThis.matchMedia?.('(pointer: coarse)').matches ?? false;

export const validatePlayingCard = (
  cardToPlay: AnyCard,
  input: SerializedInput,
  ctx: TutorialContext,
  followupSpaces: BoardSpace[]
): TutorialStepValidationResult => {
  const gamePhaseState = ctx.game.gamePhaseSystem.getState();
  if (gamePhaseState === GAME_PHASES.MAIN) {
    if (
      input.type !== 'declarePlayCard' ||
      input.payload.id !== cardToPlay.id
    ) {
      return {
        isValid: false,
        reason: `Play the ${cardToPlay.blueprint.name} in your hand.`
      };
    }
  } else {
    if (
      input.type !== 'selectSpaceOnBoard' &&
      input.type !== 'cancelInteraction' &&
      input.type !== 'cancelPlayingCard'
    ) {
      return {
        isValid: false,
        reason: 'Drag your card on the highlighted space.'
      };
    }
    if (input.type === 'selectSpaceOnBoard') {
      const spaceIds = followupSpaces.map(space => space.id);
      if (!spaceIds.includes(input.payload.id)) {
        return {
          isValid: false,
          reason: 'Drag your card on the highlighted space.'
        };
      }
    }
  }
  return {
    isValid: true
  };
};

export const validateMovingMinion = (
  minionToMove: AnyCard,
  input: SerializedInput,
  ctx: TutorialContext,
  // any empty space of this battlefield is accepted: the position inside a battlefield doesn't matter in the missions
  zone: BattlefieldZone
): TutorialStepValidationResult => {
  const reason = `Move your ${minionToMove.blueprint.name} to the ${BATTLEFIELD_NAMES[zone]}.`;
  if (input.type !== 'move' || input.payload.cardId !== minionToMove.id) {
    return { isValid: false, reason };
  }
  const isEmptySpaceOfZone = getEmptyBattlefieldSpaces(ctx, zone).some(
    space =>
      space.position.zone === input.payload.zone &&
      space.index === input.payload.index
  );
  if (!isEmptySpaceOfZone) {
    return { isValid: false, reason };
  }
  return {
    isValid: true
  };
};

/**
 * A Secret placed on a battlefield: playing it, then picking the Location of that battlefield.
 */
export const validatePlayingSecret = (
  secret: AnyCard,
  input: SerializedInput,
  ctx: TutorialContext,
  zone: BattlefieldZone
): TutorialStepValidationResult => {
  const gamePhaseState = ctx.game.gamePhaseSystem.getState();
  const reason = `Drag your ${secret.blueprint.name} onto the Location of the ${BATTLEFIELD_NAMES[zone]}.`;
  if (gamePhaseState === GAME_PHASES.MAIN) {
    return input.type === 'declarePlayCard' && input.payload.id === secret.id
      ? { isValid: true }
      : { isValid: false, reason };
  }
  if (
    input.type === 'cancelInteraction' ||
    input.type === 'cancelPlayingCard' ||
    input.type === 'commitCardSelection'
  ) {
    return { isValid: true };
  }
  return input.type === 'selectCardOnBoard' &&
    input.payload.cardId === getLocationCard(ctx, zone).id
    ? { isValid: true }
    : { isValid: false, reason };
};

export const findCardInHand = (ctx: TutorialContext, blueprintId: string) =>
  ctx.game.playerSystem.player1.cardManager.hand.find(
    card => card.blueprintId === blueprintId
  );

/**
 * Goes to the next step when the subscribed event first happens. Use it with `solveCondition: () => false`.
 * Step conditions are only checked when an input ends, which is too late for choices:
 * a choice made at the end of a turn starts inside the input that ended the turn, and that input only ends once the choice is made.
 */
export const goToNextStepOn = (
  ctx: TutorialContext,
  subscribe: (callback: () => void) => () => void
) => {
  let isDone = false;
  const unsub = subscribe(() => {
    if (isDone) return;
    isDone = true;
    // lets the game finish what it was doing first
    setTimeout(() => {
      unsub();
      void ctx.next();
    });
  });
};

const BATTLEFIELD_NAMES: Record<BattlefieldZone, string> = {
  [CARD_LOCATIONS.LEFT_BATTLEFIELD]: 'left battlefield',
  [CARD_LOCATIONS.RIGHT_BATTLEFIELD]: 'right battlefield'
};

export const getEmptyBattlefieldSpaces = (
  ctx: TutorialContext,
  zone: BattlefieldZone
) => {
  const boardSide = ctx.game.playerSystem.player1.boardSide;
  const battlefield =
    zone === CARD_LOCATIONS.LEFT_BATTLEFIELD
      ? boardSide.leftBattlefield
      : boardSide.rightBattlefield;
  return battlefield.spaces.filter(space => space.isEmpty);
};

/**
 * The space a move gesture points to. Players can move to any empty space of the battlefield,
 * so this is only a suggestion: the preferred space when it is free, otherwise the first free one.
 */
export const suggestedBattlefieldSpaceElement = (
  ctx: TutorialContext,
  zone: BattlefieldZone,
  preferredIndex = 0
) => {
  const emptySpaces = getEmptyBattlefieldSpaces(ctx, zone);
  const space =
    emptySpaces.find(space => space.index === preferredIndex) ?? emptySpaces[0];
  if (!space) return null;
  return ctx.client.ui.DOMSelectors.boardSpace(space.id).element;
};

// the space the minion is on, where drag gestures start for moving, attacking or scoring
export const minionSpaceElement = (
  ctx: TutorialContext,
  minion: MinionCard
) => {
  if (!minion.position) return null;
  return ctx.client.ui.DOMSelectors.boardSpace(minion.position.id).element;
};

// each battlefield has a single location card, owned by one of the two players
export const getLocationCard = (
  ctx: TutorialContext,
  zone: BattlefieldZone
) => {
  const key =
    zone === CARD_LOCATIONS.LEFT_BATTLEFIELD
      ? 'leftBattlefield'
      : 'rightBattlefield';
  return (ctx.game.playerSystem.player1.boardSide[key].locationCard ??
    ctx.game.playerSystem.player2.boardSide[key].locationCard)!;
};

export const getEmptyBaseSpaces = (ctx: TutorialContext) =>
  ctx.game.playerSystem.player1.boardSide.base.filter(space => space.isEmpty);

export const cardInHandElement = (ctx: TutorialContext, card: AnyCard) => {
  if (card.location !== CARD_LOCATIONS.HAND) return null;
  return ctx.client.ui.DOMSelectors.cardInHand(
    card.id,
    ctx.game.playerSystem.player1.id
  ).element;
};

export const cardOnBoardElement = (ctx: TutorialContext, card: AnyCard) =>
  ctx.client.ui.DOMSelectors.cardOnBoard(card.id).element;

export const emptyBaseSpaceElement = (ctx: TutorialContext) => {
  const [space] = getEmptyBaseSpaces(ctx);
  if (!space) return null;
  return ctx.client.ui.DOMSelectors.boardSpace(space.id).element;
};

// cards are looked up again every time: after a retry, the cards of the previous game are stale
export const findMinionOf = (
  ctx: TutorialContext,
  player: 'player1' | 'player2',
  blueprintId: string
) =>
  ctx.game.playerSystem[player].minions.find(
    minion => minion.blueprintId === blueprintId
  ) as MinionCard | undefined;

// The nth copy of a card, wherever it is, counting from 0 in the order the copies were created.
// Card ids come out the same on replay, so this finds the same card after a retry
export const nthCardOf = <T extends AnyCard = MinionCard>(
  ctx: TutorialContext,
  player: 'player1' | 'player2',
  blueprintId: string,
  n = 0
) =>
  ctx.game.cardSystem.cards.filter(
    card =>
      card.blueprintId === blueprintId &&
      card.player.equals(ctx.game.playerSystem[player])
  )[n] as T | undefined;

/**
 * Goes to the next step when the game asks the players to choose cards, like the per-turn replace
 * at the start of a turn. Call it in the step's setup, with `solveCondition: () => false`.
 */
export const goToNextStepOnCardChoice = (ctx: TutorialContext) => {
  goToNextStepOn(ctx, callback =>
    ctx.game.on(GAME_EVENTS.INTERACTION_AFTER_CHANGE_STATE, async event => {
      if (event.data.to.state === INTERACTION_STATES.CHOOSING_CARDS) {
        callback();
      }
    })
  );
};

// the cards player 1 is asked to choose from, in the order of the choice's indices
export const getCardChoicesOfPlayer1 = (ctx: TutorialContext) => {
  if (ctx.game.interaction.getState() !== INTERACTION_STATES.CHOOSING_CARDS) {
    return [];
  }
  return ctx.game.interaction
    .getContext<'choosing_cards'>()
    .ctx.getChoices(ctx.game.playerSystem.player1)
    .map(choice => choice.card);
};

// the main phase of a turn has started. Turns count from 1
export const hasTurnStarted = (turn: number) => (ctx: TutorialContext) =>
  ctx.game.turnSystem.elapsedTurns === turn - 1 &&
  ctx.game.gamePhaseSystem.getState() === GAME_PHASES.MAIN;

let highlightCount = 0;
export const highlight = (
  ctx: TutorialContext,
  element: HTMLElement | null
) => {
  highlightCount++;
  ctx.client.ui.highlightedElement = element;
};

/**
 * For something that is still on its way, like a card that is being drawn, when the player goes through the texts fast.
 * Not to be awaited in the first text of a new game: its board is only shown once that text has been entered.
 */
export const highlightOnceThere = async (
  ctx: TutorialContext,
  find: () => Nullable<HTMLElement>
) => {
  highlight(ctx, null);
  const count = highlightCount;
  for (let tries = 0; tries < 30; tries++) {
    // something else is highlighted since, or nothing should be anymore
    if (count !== highlightCount) return;
    const element = find();
    if (element) return highlight(ctx, element);
    await waitFor(100);
  }
};

export const passButtonElement = (ctx: TutorialContext) =>
  ctx.client.ui.DOMSelectors.passButton.element;

// scoring is dragging a minion onto the Location of its battlefield
export const locationElement = (ctx: TutorialContext, zone: BattlefieldZone) =>
  ctx.client.ui.DOMSelectors.cardOnBoard(getLocationCard(ctx, zone).id).element;

export const validateScoringWith = (
  minion: MinionCard,
  input: SerializedInput,
  reason: string
): TutorialStepValidationResult =>
  input.type === 'score' && input.payload.minionId === minion.id
    ? { isValid: true }
    : { isValid: false, reason };

export const validatePassing = (
  input: SerializedInput,
  reason = 'Pass to end the turn.'
): TutorialStepValidationResult =>
  input.type === 'pass' ? { isValid: true } : { isValid: false, reason };

// any empty space of the Base is accepted
export const validateMovingMinionToBase = (
  minionToMove: AnyCard,
  input: SerializedInput,
  ctx: TutorialContext
): TutorialStepValidationResult => {
  const reason = `Move your ${minionToMove.blueprint.name} back to your Base.`;
  if (input.type !== 'move' || input.payload.cardId !== minionToMove.id) {
    return { isValid: false, reason };
  }
  const isEmptyBaseSpace = getEmptyBaseSpaces(ctx).some(
    space =>
      space.position.zone === input.payload.zone &&
      space.index === input.payload.index
  );
  return isEmptyBaseSpace ? { isValid: true } : { isValid: false, reason };
};

// the spaces of the left battlefield, the only one on a single board
export const enemySpaceId = (ctx: TutorialContext, index: number) =>
  ctx.game.playerSystem.player2.boardSide.leftBattlefield.spaces[index].id;

export const playerSpaceId = (ctx: TutorialContext, index: number) =>
  ctx.game.playerSystem.player1.boardSide.leftBattlefield.spaces[index].id;

export const canAfford = (ctx: TutorialContext, card: AnyCard) =>
  card.manaCost <= ctx.game.playerSystem.player1.mana;

const plural = (count: number, word: string) =>
  `${count} ${word}${count === 1 ? '' : 's'}`;

/** Remembers what the player leaves undone when they pass, for getUndoneFailure. Call it in the step's setup. */
export const watchPasses = (ctx: TutorialContext) => {
  ctx.meta.leftUndone = null;
  ctx.game.on(GAME_EVENTS.TURN_PASS, async event => {
    const { player1 } = ctx.game.playerSystem;
    if (!event.data.player.equals(player1)) return;
    ctx.meta.leftUndone = {
      mana: player1.cardManager.hand.some(card => canAfford(ctx, card))
        ? player1.mana
        : 0,
      minions: player1.minions.filter(minion => !minion.isExhausted).length
    };
  });
};

/** Why a turn was lost, when the player passed with something left to do. */
export const getUndoneFailure = (ctx: TutorialContext): string | null => {
  const { minions = 0, mana = 0 } = ctx.meta.leftUndone ?? {};
  if (minions > 0) {
    return `You passed with ${plural(minions, 'minion')} that could still act. A minion you play has to <b>move</b> to the battlefield, then <b>score</b>: that takes two more actions.`;
  }
  if (mana > 0) {
    return `You passed with <b>${mana} mana</b> left, and a card you could afford. Mana you don't spend is lost.`;
  }
  return null;
};

/** The score of both battlefields when the last turn ended, for a goal that is about both. */
export const getScoresWhenTurnEnded = (ctx: TutorialContext) => {
  const influence = getInfluenceWhenTurnEnded(ctx);
  if (!influence) return '';
  const [left, right] = [
    influence[CARD_LOCATIONS.LEFT_BATTLEFIELD],
    influence[CARD_LOCATIONS.RIGHT_BATTLEFIELD]
  ].map(({ player, opponent }) => `<b>${player} to ${opponent}</b>`);
  return `${left} on the left, ${right} on the right.`;
};
