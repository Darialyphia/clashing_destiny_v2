import { describe, expect, it } from 'vitest';
import { playAIMatch, recordSavedMatch, type SavedMatch } from '../../src/ai/ai-match';
import { AISystem } from '../../src/ai/ai.system';
import { CARD_KINDS } from '../../src/card/card.enums';
import { CARDS_DICTIONARY } from '../../src/card/sets';
import { Game, type GameOptions } from '../../src/game/game';
import { GAME_PHASES } from '../../src/game/game.enums';
import { GAME_EVENTS } from '../../src/game/game.events';
import { getReplayStateAt, type GameReplay } from '../../src/game/replay';

const TIMEOUT_MS = 60_000;

const buildDeck = () => {
  const blueprints = Object.values(CARDS_DICTIONARY).filter(b => b.collectable);
  const minions = blueprints.filter(b => b.kind === CARD_KINDS.MINION);
  const locations = blueprints.filter(b => b.kind === CARD_KINDS.LOCATION);
  return [...minions.slice(0, 30), ...locations.slice(0, 4)].map(({ id }) => ({
    blueprintId: id,
    isFoil: false
  }));
};

const options = {
  rngSeed: 'ai-match',
  players: [
    { id: 'p1', name: 'AI 1', deck: { cards: buildDeck() } },
    { id: 'p2', name: 'AI 2', deck: { cards: buildDeck() } }
  ] as GameOptions['players']
};

const getLastPhase = (replay: GameReplay) => {
  const snapshot = getReplayStateAt(replay, replay.snapshots.length - 1);
  if (snapshot.kind === 'error') throw new Error('The replay ends on an error');
  return snapshot.state.phase.state;
};

describe('playAIMatch', () => {
  it(
    'records a whole game, without the errors of refused moves',
    async () => {
      const turns: number[] = [];
      const replay = await playAIMatch(options, { onTurnStart: t => turns.push(t) });

      expect(getLastPhase(replay)).toBe(GAME_PHASES.GAME_END);
      expect(turns.length).toBeGreaterThan(1);
      expect(turns).toEqual(turns.map((_, index) => index + 1));
      const events = replay.snapshots.flatMap(snapshot => snapshot.events);
      expect(events.some(e => e.eventName === GAME_EVENTS.GAME_OVER)).toBe(true);
      expect(events.some(e => e.eventName === GAME_EVENTS.ERROR)).toBe(false);
      // it is sent by a web worker
      expect(() => structuredClone(JSON.parse(JSON.stringify(replay)))).not.toThrow();
    },
    TIMEOUT_MS
  );
});

describe('recordSavedMatch', () => {
  const playAndSave = async (): Promise<SavedMatch> => {
    const game = new Game({
      ...options,
      id: 'saved',
      overrides: { cardPool: CARDS_DICTIONARY }
    });
    const players = ['p1', 'p2'].map(
      id => new AISystem(game, id, { minMoveDuration: 0 })
    );
    players.forEach(player => player.initialize());
    const end = new Promise<void>(resolve => {
      game.on(GAME_EVENTS.NEW_SNAPSHOT, () => {
        if (game.gamePhaseSystem.getState() === GAME_PHASES.GAME_END) resolve();
      });
    });
    await game.initialize();
    await end;
    players.forEach(player => player.shutdown());
    const saved = {
      replay: JSON.parse(JSON.stringify(game.serialize())),
      victoryPoints: Object.fromEntries(
        game.playerSystem.players.map(player => [player.id, player.victoryPoints])
      ),
      contestants: {
        p1: { controller: 'sonnet', deck: 'songhai' },
        p2: { controller: 'heuristic', deck: 'lyonar' }
      }
    };
    game.shutdown();
    return saved;
  };

  it(
    'plays a saved match again, and refuses one that goes differently',
    async () => {
      const saved = await playAndSave();

      const replay = await recordSavedMatch(saved);
      expect(getLastPhase(replay)).toBe(GAME_PHASES.GAME_END);
      expect(replay.initialState.players.map(player => player.name)).toEqual([
        'sonnet (songhai)',
        'heuristic (lyonar)'
      ]);

      const unfinished = {
        ...saved,
        replay: { ...saved.replay, history: saved.replay.history.slice(0, 10) }
      };
      await expect(recordSavedMatch(unfinished)).rejects.toThrow(/does not play out/);
    },
    TIMEOUT_MS
  );
});
