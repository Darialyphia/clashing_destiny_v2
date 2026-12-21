import { afterEach, describe, expect, it, vi } from 'vitest';
import { Game } from '../../src/game/game';
import { GAME_EVENTS } from '../../src/game/game.events';
import { GAME_PHASES, INTERACTION_STATES } from '../../src/game/game.enums';
import { AIMoveEvaluator } from '../../src/ai/ai-move-evaluator';
import type { SerializedInput } from '../../src/input/input-system';
import { REPLAY_PLAYER_IDS, replayGameOptions } from '../helpers/replay-game';

const mulliganAnswer = (playerId: string, indices: number[]): SerializedInput => ({
  type: 'chooseCards',
  payload: { playerId, indices }
});

// both players are played by the heuristic AI, one input at a time, each input settling before the next
const playWithAI = async (game: Game, maxInputs: number) => {
  const cancelledPlays = new Set<string>();
  game.on(GAME_EVENTS.TURN_START, () => cancelledPlays.clear());
  game.on(GAME_EVENTS.CANCEL_PLAY, event => {
    cancelledPlays.add(event.data.card.id);
  });
  const evaluators = Object.values(REPLAY_PLAYER_IDS).map(
    id => new AIMoveEvaluator(game, id, { cancelledPlays })
  );

  for (let i = 0; i < maxInputs; i++) {
    if (game.gamePhaseSystem.getState() === GAME_PHASES.GAME_END) return;
    const [activePlayer] = game.activePlayers;
    const evaluator = evaluators.find(e => e.player.equals(activePlayer))!;
    const [bestMove] = evaluator.getPossibleMoves();
    await game.inputSystem.dispatchAndSettle(bestMove.input);
  }
};

describe('game initialization and history replay', () => {
  const games: Game[] = [];

  const createGame = (history: SerializedInput[] = []) => {
    const game = new Game(replayGameOptions(history));
    games.push(game);
    return game;
  };

  afterEach(() => {
    vi.useRealTimers();
    for (const game of games.splice(0)) game.shutdown();
  });

  it('initializes without waiting on timers, the opening mulligan waiting for both players', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout'] });
    const game = createGame();

    await game.initialize();

    expect(game.interaction.getState()).toBe(INTERACTION_STATES.CHOOSING_CARDS);
    expect(game.inputSystem.isPaused).toBe(true);
    expect(game.activePlayers.map(p => p.id)).toEqual([
      REPLAY_PLAYER_IDS.player1,
      REPLAY_PLAYER_IDS.player2
    ]);
  });

  it('settles in the main phase once both players answered the opening mulligan', async () => {
    const game = createGame();
    await game.initialize();

    await game.dispatch(mulliganAnswer(REPLAY_PLAYER_IDS.player1, [0, 1]));
    await game.dispatch(mulliganAnswer(REPLAY_PLAYER_IDS.player2, []));
    await game.inputSystem.untilSettled();

    expect(game.gamePhaseSystem.getState()).toBe(GAME_PHASES.MAIN);
    expect(game.interaction.getState()).toBe(INTERACTION_STATES.IDLE);
    expect(game.inputSystem.isSettled).toBe(true);
    // the snapshot of the main phase is taken by the input queue
    const latest = game.snapshotSystem.getLatestOmniscientSnapshot();
    expect(latest.kind === 'state' && latest.state.phase.state).toBe(GAME_PHASES.MAIN);
  });

  it('runs an input sent before the opening mulligan resolved only after it resolved', async () => {
    const game = createGame();
    await game.initialize();
    await game.dispatch(mulliganAnswer(REPLAY_PLAYER_IDS.player1, []));

    // the mulligan resumes when the last player answers, without the answer awaiting it
    await game.dispatch(mulliganAnswer(REPLAY_PLAYER_IDS.player2, []));
    const initiativePlayerId = game.turnSystem.initiativePlayer.id;
    void game.dispatch({ type: 'pass', payload: { playerId: initiativePlayerId } });
    await game.inputSystem.untilSettled();

    expect(game.inputSystem.serialize().map(input => input.type)).toEqual(['chooseCards', 'chooseCards', 'pass']);
    expect(game.turnSystem.initiativePlayer.id).not.toBe(initiativePlayerId);
  });

  it('replays a history ending during a choice, waiting for the players still choosing', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout'] });
    const game = createGame([mulliganAnswer(REPLAY_PLAYER_IDS.player1, [0])]);

    await game.initialize();

    expect(game.interaction.getState()).toBe(INTERACTION_STATES.CHOOSING_CARDS);
    expect(game.activePlayers.map(p => p.id)).toEqual([REPLAY_PLAYER_IDS.player2]);
  });

  it('replays the history of a played game into the same state, without waiting on timers', async () => {
    const live = createGame();
    await live.initialize();
    await playWithAI(live, 80);
    const history = live.inputSystem.serialize();
    // the history goes past a turn end, whose mulligan pauses the game inside the input ending the turn
    expect(live.turnSystem.elapsedTurns).toBeGreaterThanOrEqual(1);

    vi.useFakeTimers({ toFake: ['setTimeout'] });
    const replay = createGame(history);
    await replay.initialize();

    expect(replay.inputSystem.serialize()).toEqual(history);
    expect(replay.snapshotSystem.serializeCurrentState()).toEqual(
      live.snapshotSystem.serializeCurrentState()
    );
  });

  it('settles after an unexpected error, which leaves no input able to run', async () => {
    const game = createGame();
    await game.initialize();
    await game.dispatch(mulliganAnswer(REPLAY_PLAYER_IDS.player1, []));
    await game.dispatch(mulliganAnswer(REPLAY_PLAYER_IDS.player2, []));
    await game.inputSystem.untilSettled();
    vi.spyOn(game.inputSystem, 'handleInput').mockRejectedValueOnce(new Error('boom'));

    await game.dispatch({
      type: 'pass',
      payload: { playerId: game.turnSystem.initiativePlayer.id }
    });

    await expect(game.inputSystem.untilSettled()).resolves.toBeUndefined();
  });
});
