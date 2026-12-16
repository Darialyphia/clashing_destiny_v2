import type { NetworkAdapter } from '@game/engine/src/client/client';
import type { GameOptions } from '@game/engine/src/game/game';
import AIWorker from '@/ai.worker?worker';
import { provideGameClient } from './useGameClient';
import { useFxAdapter } from './useFxAdapter';

export type AIGameOptions = Pick<GameOptions, 'players' | 'rngSeed'> & {
  // the human player, whose side of the game the client shows
  playerId: string;
  aiPlayerId: string;
};

/**
 * Runs a game against the AI in a web worker, and provides a game client showing it from the human player's side.
 * The worker is terminated with the component that calls this.
 */
export const provideAIGame = ({
  playerId,
  aiPlayerId,
  ...options
}: AIGameOptions) => {
  const worker = new AIWorker();
  onScopeDispose(() => worker.terminate());

  worker.postMessage({
    type: 'init',
    payload: {
      options: JSON.parse(JSON.stringify(options)),
      playerId,
      aiPlayerId
    }
  });

  const networkAdapter: NetworkAdapter = {
    dispatch: input => {
      worker.postMessage({
        type: 'dispatch',
        payload: { input: JSON.parse(JSON.stringify(input)) }
      });
    },
    subscribe(cb) {
      worker.addEventListener('message', event => {
        if (event.data.type === 'update') {
          cb(event.data.payload);
        }
      });
    },
    resync() {
      return new Promise(resolve => {
        const onMessage = (event: MessageEvent) => {
          if (event.data.type !== 'resynced') return;
          worker.removeEventListener('message', onMessage);
          resolve(event.data.payload);
        };
        worker.addEventListener('message', onMessage);
        worker.postMessage({ type: 'resync', payload: { playerId } });
      });
    }
  };

  const fxAdapter = useFxAdapter();

  const ctx = provideGameClient({
    networkAdapter,
    fxAdapter,
    gameType: 'local',
    playerId,
    isSpectator: false
  });

  worker.addEventListener('message', event => {
    if (event.data.type !== 'ready') return;
    void ctx.client.value.initialize(
      event.data.payload.snapshot,
      event.data.payload.history,
      event.data.payload.events
    );
  });

  return ctx;
};
