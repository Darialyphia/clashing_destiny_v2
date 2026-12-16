/// <reference lib="webworker" />
import { Game, type GameOptions } from '@game/engine/src/game/game';
import { makeSandboxGameOptions } from '@game/engine/src/game/sandbox';
import type { SerializedInput } from '@game/engine/src/input/input-system';
import { match } from 'ts-pattern';
import { consoleLogger } from '@game/engine/src/utils/logger';
import { AISystem } from '@game/engine/src/ai/ai.system';

type AiWorkerEvent =
  | {
      type: 'init';
      payload: {
        options: Pick<GameOptions, 'players' | 'rngSeed'>;
        // the human player: they only see their side of the game, and only play for themselves
        playerId: string;
        aiPlayerId: string;
      };
    }
  | { type: 'dispatch'; payload: { input: SerializedInput } }
  | { type: 'debug' }
  | { type: 'resync'; payload: { playerId: string } };

let game: Game;
let playerId: string;
self.addEventListener('message', ({ data }) => {
  const options = data as AiWorkerEvent;

  match(options)
    .with({ type: 'debug' }, () => {
      console.log(game);
    })
    .with({ type: 'resync' }, ({ payload }) => {
      self.postMessage({
        type: 'resynced',
        payload: {
          snapshot: game.snapshotSystem.getLatestSnapshotForPlayer(
            payload.playerId
          ),
          history: game.inputSystem.serialize(),
          events: game.snapshotSystem.getEventLogForPlayer(payload.playerId)
        }
      });
    })
    .with({ type: 'init' }, async ({ payload }) => {
      playerId = payload.playerId;
      game = new Game(makeSandboxGameOptions(payload.options));
      game.logger.addLogger(consoleLogger);

      const ai = new AISystem(game, payload.aiPlayerId);
      ai.initialize();

      await game.initialize();
      self.postMessage({
        type: 'ready',
        payload: {
          snapshot: game.snapshotSystem.getLatestSnapshotForPlayer(playerId),
          history: game.inputSystem.serialize(),
          events: game.snapshotSystem.getEventLogForPlayer(playerId)
        }
      });
      game.subscribeForPlayer(playerId, snapshot => {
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
    .with({ type: 'dispatch' }, async ({ payload }) => {
      // as on the game server: an input naming the AI would let the human play its cards
      payload.input.payload.playerId = playerId;
      game.dispatch(payload.input);
    })

    .exhaustive();
});
