/// <reference lib="webworker" />
import { Game, type GameOptions } from '@game/engine/src/game/game';
import { makeSandboxGameOptions } from '@game/engine/src/game/sandbox';
import type { SerializedInput } from '@game/engine/src/input/input-system';
import { match } from 'ts-pattern';
import { consoleLogger } from '@game/engine/src/utils/logger';
import {
  AIMoveEvaluator,
  type DescribedAIMove
} from '@game/engine/src/ai/ai-move-evaluator';

export type SandboxEvaluatedMoves = {
  playerId: string;
  // best first: empty when the player is not the one expected to act
  moves: DescribedAIMove[];
};

type SandboxWorkerEvent =
  | {
      type: 'init';
      payload: {
        options: Pick<GameOptions, 'players' | 'rngSeed'>;
      };
    }
  | { type: 'dispatch'; payload: { input: SerializedInput } }
  | { type: 'debug' }
  | { type: 'resync' }
  | { type: 'rewind'; payload: { step: number } }
  | { type: 'evaluateMoves'; payload: { playerId: string } };

let game: Game;
self.addEventListener('message', ({ data }) => {
  const options = data as SandboxWorkerEvent;

  match(options)
    .with({ type: 'debug' }, () => {
      console.log(game);
    })
    .with({ type: 'resync' }, () => {
      self.postMessage({
        type: 'resynced',
        payload: {
          snapshot: game.snapshotSystem.getLatestOmniscientSnapshot(),
          history: game.inputSystem.serialize(),
          events: game.snapshotSystem.getOmniscientEventLog()
        }
      });
    })
    .with({ type: 'init' }, async ({ payload }) => {
      game = new Game(makeSandboxGameOptions(payload.options));
      game.logger.addLogger(consoleLogger);

      await game.initialize();
      self.postMessage({
        type: 'ready',
        payload: {
          snapshot: game.snapshotSystem.getLatestOmniscientSnapshot(),
          events: game.snapshotSystem.getOmniscientEventLog()
        }
      });
      game.subscribeOmniscient(snapshot => {
        // helper to find malformed events that would break structuredClone
        snapshot.events.forEach(event => {
          try {
            JSON.stringify(event);
          } catch {
            console.error('Error stringifying event:', event.eventName, event);
          }
        });

        self.postMessage({
          type: 'update',
          payload: snapshot
        });
      });
    })
    .with({ type: 'evaluateMoves' }, ({ payload }) => {
      const moves = new AIMoveEvaluator(
        game,
        payload.playerId
      ).getDescribedPossibleMoves();
      console.groupCollapsed(
        `[Sandbox] ${moves.length} possible moves for ${payload.playerId}`
      );
      console.table(
        moves.map(move => ({ score: move.score, move: move.description }))
      );
      console.log(moves);
      console.groupEnd();

      const result: SandboxEvaluatedMoves = { playerId: payload.playerId, moves };
      self.postMessage({ type: 'movesEvaluated', payload: result });
    })
    .with({ type: 'dispatch' }, async ({ payload }) => {
      game.dispatch(payload.input);
    })
    .with({ type: 'rewind' }, async ({ payload }) => {
      if (!game) {
        console.warn('Game not initialized yet, cannot rewind');
      }
      const history = game.inputSystem.serialize().slice(0, payload.step + 1);
      game = new Game({ ...game.options, history });
      game.logger.addLogger(consoleLogger);

      await game.initialize();

      self.postMessage({
        type: 'ready',
        payload: {
          snapshot: game.snapshotSystem.getLatestOmniscientSnapshot(),
          history: game.inputSystem.serialize(),
          events: game.snapshotSystem.getOmniscientEventLog()
        }
      });

      game.subscribeOmniscient(snapshot => {
        // helper to find malformed events that would break structuredClone
        snapshot.events.forEach(event => {
          try {
            JSON.stringify(event);
          } catch {
            console.error('Error stringifying event:', event.eventName, event);
          }
        });

        self.postMessage({
          type: 'update',
          payload: snapshot
        });
      });
    })
    .exhaustive();
});
