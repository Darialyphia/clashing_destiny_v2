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
import type { CardViewModel } from '@game/engine/src/client/view-models/card.model';
import { CARD_LOCATIONS } from '@game/engine/src/card/card.enums';
import type { MinionCard } from '@game/engine/src/card/entities/minion.entity';
import type { BattlefieldZone } from '@game/engine/src/tutorial/v2/tutorial-goals';
// the rule-based opponent of the skirmishes
export {
  startTutorialAi,
  TUTORIAL_AI_PROFILES,
  type TutorialAiProfile
} from '@game/engine/src/tutorial/v2/tutorial-ai';

// the goal checks for solveCondition and failedCondition live in the engine, next to the tutorial
export {
  startGoal,
  hasMoreInfluenceWhenTurnEnded,
  isCardDestroyed,
  hasVictoryPoints,
  hasWonGame,
  hasLostGame,
  hasRunOutOfTurns,
  type BattlefieldZone
} from '@game/engine/src/tutorial/v2/tutorial-goals';

// The device is used with a finger: there is nothing to hover with, a card is read by holding it.
// The missions are also run without a browser
export const isTouchDevice =
  globalThis.matchMedia?.('(pointer: coarse)').matches ?? false;

export const dispatchSequence = async (
  ctx: TutorialContext,
  sequence: Array<() => SerializedInput>,
  options: {
    // dispatch the first input right away instead of waiting for the next client update.
    // Needed when nothing else will update the client, like at the start of a turn:
    // snapshots without any change are skipped, so the update would never come.
    immediate?: boolean;
  } = {}
) => {
  let step = 0;
  if (options.immediate && sequence.length > 0) {
    ctx.game.dispatch(sequence[0]());
    step = 1;
    if (sequence.length === 1) return;
  }
  const stop = ctx.client.onUpdateCompleted(async () => {
    await waitFor(100);
    if (step < sequence.length) {
      ctx.game.dispatch(sequence[step]());
      step++;
    }
    if (step >= sequence.length) {
      stop();
    }
  });
};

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

export const validatePlayingSpell = (
  spell: AnyCard,
  input: SerializedInput,
  ctx: TutorialContext,
  allowedTargets: AnyCard[]
): TutorialStepValidationResult => {
  const gamePhaseState = ctx.game.gamePhaseSystem.getState();
  if (gamePhaseState === GAME_PHASES.MAIN) {
    if (input.type !== 'declarePlayCard' || input.payload.id !== spell.id) {
      return {
        isValid: false,
        reason: `Play the ${spell.blueprint.name} in your hand.`
      };
    }
    return { isValid: true };
  }

  if (
    input.type === 'cancelInteraction' ||
    input.type === 'cancelPlayingCard'
  ) {
    return { isValid: true };
  }

  const targetNames = [
    ...new Set(allowedTargets.map(target => target.blueprint.name))
  ].join(' or ');
  if (input.type !== 'selectCardOnBoard') {
    return {
      isValid: false,
      reason: `Drag your ${spell.blueprint.name} onto the ${targetNames}.`
    };
  }
  if (!allowedTargets.some(target => target.id === input.payload.cardId)) {
    return {
      isValid: false,
      reason: `Target the ${targetNames} with your ${spell.blueprint.name}.`
    };
  }

  return { isValid: true };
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

export const getCardViewModel = (ctx: TutorialContext, card: AnyCard) =>
  ctx.client.state.entities[card.id] as CardViewModel;

export const findCardInHand = (ctx: TutorialContext, blueprintId: string) =>
  ctx.game.playerSystem.player1.cardManager.hand.find(
    card => card.blueprintId === blueprintId
  );

export const makeOpponentPassUntilNextTurn = (ctx: TutorialContext) => {
  const p2 = ctx.game.playerSystem.player2;
  const unsub = ctx.game.on(GAME_EVENTS.TURN_INITATIVE_CHANGE, async event => {
    if (!event.data.newInitiativePlayer.equals(p2)) return;
    await waitFor(500);
    ctx.game.dispatch({ type: 'pass', payload: { playerId: p2.id } });
  });
  ctx.game.once(GAME_EVENTS.TURN_START, unsub);
};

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

export const findOpponentMinion = (ctx: TutorialContext, blueprintId: string) =>
  ctx.game.playerSystem.player2.minions.find(
    minion => minion.blueprintId === blueprintId
  );

export const findPlayerMinion = (ctx: TutorialContext, blueprintId: string) =>
  ctx.game.playerSystem.player1.minions.find(
    minion => minion.blueprintId === blueprintId
  );
export const findOpponentCardInHand = (
  ctx: TutorialContext,
  blueprintId: string
) =>
  ctx.game.playerSystem.player2.cardManager.hand.find(
    card => card.blueprintId === blueprintId
  )!;

export const getEmptyBaseSpaces = (ctx: TutorialContext) =>
  ctx.game.playerSystem.player1.boardSide.base.filter(space => space.isEmpty);

export const cardInHandElement = (ctx: TutorialContext, card: AnyCard) => {
  if (card.location !== CARD_LOCATIONS.HAND) return null;
  return ctx.client.ui.DOMSelectors.cardInHand(
    card.id,
    ctx.game.playerSystem.player1.id
  ).element;
};

// in milliseconds: a card is large as soon as it's held, and a finger gets tired of holding it
const HOLD_DELAY = 700;

/**
 * Calls onRead once the player has kept the mouse on a card for delayMs, long enough to read it,
 * or held it with a finger.
 * Listens on the document, as the hand and the board redraw their cards. The card is looked up on each hover,
 * so it may arrive after this is called. Returns a function that stops listening.
 */
const onCardRead = (
  ctx: TutorialContext,
  card: (ctx: TutorialContext) => Nullable<AnyCard>,
  getSelector: (card: AnyCard) => string,
  onRead: () => void,
  delayMs: number
) => {
  let timeout: ReturnType<typeof setTimeout> | null = null;
  const isOnCard = (target: EventTarget | null) => {
    const current = card(ctx);
    if (!current || !(target instanceof Element)) return false;
    return target.closest(getSelector(current)) !== null;
  };
  const stopWaiting = () => {
    if (timeout) clearTimeout(timeout);
    timeout = null;
  };
  const onMouseOver = (event: MouseEvent) => {
    if (timeout || !isOnCard(event.target)) return;
    timeout = setTimeout(onRead, delayMs);
  };
  // moving between the card's own elements is not leaving it
  const onMouseOut = (event: MouseEvent) => {
    if (!isOnCard(event.relatedTarget)) stopWaiting();
  };
  const onPointerDown = (event: PointerEvent) => {
    if (event.pointerType === 'mouse' || !isOnCard(event.target)) return;
    stopWaiting();
    timeout = setTimeout(onRead, HOLD_DELAY);
  };
  const onPointerUp = (event: PointerEvent) => {
    if (event.pointerType !== 'mouse') stopWaiting();
  };
  document.addEventListener('mouseover', onMouseOver);
  document.addEventListener('mouseout', onMouseOut);
  document.addEventListener('pointerdown', onPointerDown);
  document.addEventListener('pointerup', onPointerUp);
  document.addEventListener('pointercancel', onPointerUp);
  return () => {
    document.removeEventListener('mouseover', onMouseOver);
    document.removeEventListener('mouseout', onMouseOut);
    document.removeEventListener('pointerdown', onPointerDown);
    document.removeEventListener('pointerup', onPointerUp);
    document.removeEventListener('pointercancel', onPointerUp);
    stopWaiting();
  };
};

// a card of the player's hand, see onCardRead
export const onCardInHandRead = (
  ctx: TutorialContext,
  card: (ctx: TutorialContext) => Nullable<AnyCard>,
  onRead: () => void,
  delayMs = 1500
) =>
  onCardRead(
    ctx,
    card,
    current =>
      ctx.client.ui.DOMSelectors.cardInHand(
        current.id,
        ctx.game.playerSystem.player1.id
      ).selector,
    onRead,
    delayMs
  );

// a card on the board, a Location for instance, see onCardRead
export const onCardOnBoardRead = (
  ctx: TutorialContext,
  card: (ctx: TutorialContext) => Nullable<AnyCard>,
  onRead: () => void,
  delayMs = 1500
) =>
  onCardRead(
    ctx,
    card,
    current => ctx.client.ui.DOMSelectors.cardOnBoard(current.id).selector,
    onRead,
    delayMs
  );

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

// wherever the card is: in hand, being played or on the board. Only for cards a side has one of
export const findCardOf = (
  ctx: TutorialContext,
  player: 'player1' | 'player2',
  blueprintId: string
) =>
  ctx.game.cardSystem.cards.find(
    card =>
      card.blueprintId === blueprintId &&
      card.player.equals(ctx.game.playerSystem[player])
  );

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

// step conditions are checked after each input: this one is true right after the player passes
export const hasPlayerPassed = (ctx: TutorialContext) => {
  const lastInput = ctx.game.inputSystem.serialize().at(-1);
  return (
    lastInput?.type === 'pass' &&
    lastInput.payload.playerId === ctx.game.playerSystem.player1.id
  );
};

export const isOpponentActing = (ctx: TutorialContext) =>
  ctx.game.turnSystem.initiativePlayer.equals(ctx.game.playerSystem.player2);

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

/**
 * The per-turn replace: the player must send exactly these cards to the bottom of the deck.
 */
export const validateReplacing = (
  input: SerializedInput,
  ctx: TutorialContext,
  cardsToReplace: AnyCard[],
  reason: string
): TutorialStepValidationResult => {
  if (input.type !== 'chooseCards') return { isValid: false, reason };
  const choices = getCardChoicesOfPlayer1(ctx);
  const chosenIds = input.payload.indices
    .map(index => choices[index]?.id)
    .sort();
  const expectedIds = cardsToReplace.map(card => card.id).sort();
  return JSON.stringify(chosenIds) === JSON.stringify(expectedIds)
    ? { isValid: true }
    : { isValid: false, reason };
};

// the main phase of a turn has started. Turns count from 1
export const hasTurnStarted = (turn: number) => (ctx: TutorialContext) =>
  ctx.game.turnSystem.elapsedTurns === turn - 1 &&
  ctx.game.gamePhaseSystem.getState() === GAME_PHASES.MAIN;

export const highlight = (
  ctx: TutorialContext,
  element: HTMLElement | null
) => {
  ctx.client.ui.highlightedElement = element;
};

/** For something that is still on its way, like a card that is being drawn, when the player goes through the texts fast. */
export const highlightOnceThere = async (
  ctx: TutorialContext,
  find: () => Nullable<HTMLElement>
) => {
  highlight(ctx, null);
  for (let tries = 0; tries < 30; tries++) {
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

/**
 * A minion whose On Enter targets an enemy: playing it, its space in the Base, then its target.
 */
export const validatePlayingMinionWithTarget = (
  minion: AnyCard,
  input: SerializedInput,
  ctx: TutorialContext,
  allowedTargets: AnyCard[]
): TutorialStepValidationResult => {
  if (input.type === 'selectCardOnBoard') {
    const targetNames = [
      ...new Set(allowedTargets.map(target => target.blueprint.name))
    ].join(' or ');
    return allowedTargets.some(target => target.id === input.payload.cardId)
      ? { isValid: true }
      : {
          isValid: false,
          reason: `Target the ${targetNames} with your ${minion.blueprint.name}.`
        };
  }
  if (input.type === 'commitCardSelection') return { isValid: true };
  return validatePlayingCard(minion, input, ctx, getEmptyBaseSpaces(ctx));
};

export const validateScoring = (
  input: SerializedInput,
  allowedMinions: MinionCard[]
) => {
  if (
    input.type === 'score' &&
    allowedMinions.some(minion => minion.id === input.payload.minionId)
  ) {
    return { isValid: true as const };
  }
  return null;
};

// the spaces of the left battlefield, the only one on a single board
export const enemySpaceId = (ctx: TutorialContext, index: number) =>
  ctx.game.playerSystem.player2.boardSide.leftBattlefield.spaces[index].id;

export const playerSpaceId = (ctx: TutorialContext, index: number) =>
  ctx.game.playerSystem.player1.boardSide.leftBattlefield.spaces[index].id;

export const emptyEnemyBattlefieldIndex = (ctx: TutorialContext) =>
  ctx.game.playerSystem.player2.boardSide.leftBattlefield.spaces.find(
    space => space.isEmpty
  )!.index;

// the objective of a skirmish: the Victory Points still missing, with a hint once the player has failed it
export const skirmishObjective = (ctx: TutorialContext, hint: string) => {
  const missing =
    ctx.game.config.VICTORY_POINTS_TO_WIN -
    ctx.game.playerSystem.player1.victoryPoints;
  const objective =
    missing === 1
      ? 'Win 1 more Victory Point'
      : `Win ${missing} more Victory Points`;
  return ctx.retryCount > 0 ? `${objective}. Hint: ${hint}` : objective;
};
