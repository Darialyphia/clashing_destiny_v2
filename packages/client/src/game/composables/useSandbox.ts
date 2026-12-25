import type {
  GameClient,
  NetworkAdapter
} from '@game/engine/src/client/client';
import { type GameOptions } from '@game/engine/src/game/game';
import { provideGameClient } from './useGameClient';
import { useFxAdapter } from './useFxAdapter';
import SandboxWorker from '../sandbox-worker?worker';
import type { InjectionKey, Ref } from 'vue';
import { useSafeInject } from '@/shared/composables/useSafeInject';
import type { JSONValue } from '@game/shared';
import type { BUILT_IN_SCRIPTS } from '@game/engine/src/game/scripts/built-in-scripts';
import type { SandboxEvaluatedMoves } from '../sandbox-worker';
import type { SerializedBattlefield } from '@game/engine/src/board/battlefield';

type SandboxContext = {
  client: Ref<GameClient, GameClient>;
  playerId: Ref<string, string>;
  autoSwitchPlayer: Ref<boolean, boolean>;
  rewindOneStep: () => void;
  rewindTo: (step: number) => void;
  restart: () => void;
  addCardToHand(blueprintId: string): void;
  addCardToTopOfDeck(blueprintId: string): void;
  addCardToDiscardPile(blueprintId: string): void;
  draw(): void;
  refillMana(): void;
  setMana(playerId: string, amount: number): void;
  setLocation(zone: SerializedBattlefield['zone'], blueprintId: string): void;
  // the moves of the player we are playing as, best first, as the AI scores them: the worker logs them too
  evaluateMoves(): Promise<SandboxEvaluatedMoves>;
};

const SANDBOX_INJECTION_KEY = Symbol('sandbox') as InjectionKey<SandboxContext>;

export const provideSandbox = (
  options: Pick<GameOptions, 'players' | 'rngSeed'>
) => {
  const worker = new SandboxWorker();
  const autoSwitchPlayer = ref(true);

  worker.postMessage({
    type: 'init',
    payload: {
      options: JSON.parse(JSON.stringify(options))
    }
  });

  // @ts-expect-error
  window.__debugClient = () => {
    client.value.inspect();
  };
  // @ts-expect-error
  window.__debugGame = () => {
    worker.postMessage({ type: 'debug' });
  };

  // @ts-expect-error
  window.__debug = {
    client: () => client.value,
    playerId: () => playerId.value
  };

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
        worker.postMessage({ type: 'resync' });
      });
    }
  };

  const fxAdapter = useFxAdapter();

  const { client, playerId } = provideGameClient({
    networkAdapter,
    fxAdapter,
    gameType: 'local',
    playerId: 'p1',
    isSpectator: false
  });

  client.value.onUpdateCompleted(() => {
    if (!autoSwitchPlayer.value) return;
    const activePlayers = client.value.getActivePlayerIds();
    if (!activePlayers.includes(playerId.value)) {
      playerId.value = activePlayers[0];
    }
  });

  worker.addEventListener('message', async event => {
    if (event.data.type === 'ready') {
      await client.value.initialize(
        event.data.payload.snapshot,
        event.data.payload.history,
        event.data.payload.events
      );
      const activePlayers = client.value.getActivePlayerIds();
      playerId.value = activePlayers[0];
    }
  });

  // every edit is a runScript input, so it is in the history: rewinds and replays keep it
  const runScript = (
    scriptId: keyof typeof BUILT_IN_SCRIPTS,
    args: Record<string, JSONValue>
  ) => {
    networkAdapter.dispatch({
      type: 'runScript',
      payload: { playerId: client.value.playerId, scriptId, args }
    });
  };

  const evaluateMoves = () =>
    new Promise<SandboxEvaluatedMoves>(resolve => {
      const onMessage = (event: MessageEvent) => {
        if (event.data.type !== 'movesEvaluated') return;
        worker.removeEventListener('message', onMessage);
        resolve(event.data.payload);
      };
      worker.addEventListener('message', onMessage);
      worker.postMessage({
        type: 'evaluateMoves',
        payload: { playerId: playerId.value }
      });
    });

  const rewindTo = (step: number) => {
    worker.postMessage({ type: 'rewind', payload: { step } });
  };
  const ctx = {
    client,
    playerId,
    autoSwitchPlayer,
    rewindOneStep: () => rewindTo(client.value.history.length - 2),
    rewindTo,
    restart: () => rewindTo(0),
    addCardToHand(blueprintId: string) {
      runScript('addCardToHand', { playerId: client.value.playerId, blueprintId });
    },
    addCardToTopOfDeck(blueprintId: string) {
      runScript('addCardToDeck', {
        playerId: client.value.playerId,
        blueprintId,
        position: 'top'
      });
    },
    addCardToDiscardPile(blueprintId: string) {
      runScript('addCardToDiscardPile', {
        playerId: client.value.playerId,
        blueprintId
      });
    },
    draw() {
      runScript('drawCards', { playerId: client.value.playerId, amount: 1 });
    },
    refillMana() {
      runScript('refillMana', { playerId: client.value.playerId });
    },
    setMana(playerId: string, amount: number) {
      runScript('setMana', { playerId, amount });
    },
    setLocation(zone: SerializedBattlefield['zone'], blueprintId: string) {
      runScript('setLocation', { zone, blueprintId });
    },
    evaluateMoves
  };

  provide(SANDBOX_INJECTION_KEY, ctx);

  return ctx;
};

export const useSandbox = () => useSafeInject(SANDBOX_INJECTION_KEY);
