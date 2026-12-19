import type { GameReplay } from '@game/engine/src/game/replay';
import AIMatchWorker from '@/ai-match.worker?worker';
import type {
  AIMatchWorkerRequest,
  AIMatchWorkerResponse
} from '@/ai-match.worker';

export type AIMatchState =
  | { status: 'idle' }
  // turn is 0 until the first one starts
  | { status: 'playing'; turn: number }
  | { status: 'error'; message: string }
  | { status: 'ready'; replay: GameReplay };

/**
 * Plays games between two AIs in a web worker, and gives their recording once they end.
 * The worker is terminated with the component that calls this.
 */
export const useAIMatch = () => {
  // shallow: a replay is several megabytes and never changes
  const state = shallowRef<AIMatchState>({ status: 'idle' });
  let worker: Worker | null = null;

  const stop = () => {
    worker?.terminate();
    worker = null;
  };

  const start = (request: AIMatchWorkerRequest) => {
    stop();
    state.value = { status: 'playing', turn: 0 };
    worker = new AIMatchWorker();
    worker.addEventListener('message', event => {
      const response = event.data as AIMatchWorkerResponse;
      if (response.type === 'turn') {
        state.value = { status: 'playing', turn: response.turn };
        return;
      }
      stop();
      state.value =
        response.type === 'done'
          ? { status: 'ready', replay: JSON.parse(response.replay) }
          : { status: 'error', message: response.message };
    });
    // the worker itself could not load, or threw outside of a game
    worker.addEventListener('error', event => {
      stop();
      state.value = {
        status: 'error',
        message: event.message || 'The game could not be started.'
      };
    });
    worker.postMessage(request);
  };

  const reset = () => {
    stop();
    state.value = { status: 'idle' };
  };

  onScopeDispose(stop);

  return {
    state: readonly(state) as Readonly<Ref<AIMatchState>>,
    start,
    reset
  };
};
