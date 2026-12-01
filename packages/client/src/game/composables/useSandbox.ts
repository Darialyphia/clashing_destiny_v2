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
  moveUnit(
    unitId: string,
    position: {
      x: number;
      y: number;
    },
    silent: boolean
  ): void;
  activateUnit(unitId: string): void;
  destroyUnit(unitId: string, silent: boolean): void;
  bounceUnit(unitId: string, silent: boolean): void;
  dealDamageToUnit(unitId: string, amount: number, silent: boolean): void;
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
        event.data.payload.history
      );
      const activePlayers = client.value.getActivePlayerIds();
      playerId.value = activePlayers[0];
    }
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
      worker.postMessage({
        type: 'addCardtoHand',
        payload: { blueprintId, playerId: client.value.playerId }
      });
    },
    addCardToTopOfDeck(blueprintId: string) {
      worker.postMessage({
        type: 'addCardToTopOfDeck',
        payload: { blueprintId, playerId: client.value.playerId }
      });
    },
    addCardToDiscardPile(blueprintId: string) {
      worker.postMessage({
        type: 'addCardToDiscardPile',
        payload: { blueprintId, playerId: client.value.playerId }
      });
    },
    draw() {
      worker.postMessage({
        type: 'draw',
        payload: { playerId: client.value.playerId }
      });
    },
    refillMana() {
      worker.postMessage({
        type: 'refillMana',
        payload: { playerId: client.value.playerId }
      });
    },
    moveUnit(
      unitId: string,
      position: { x: number; y: number },
      silent: boolean
    ) {
      worker.postMessage({
        type: 'moveUnit',
        payload: { unitId, position, silent }
      });
    },
    activateUnit(unitId: string) {
      worker.postMessage({
        type: 'activateUnit',
        payload: { unitId }
      });
    },
    destroyUnit(unitId: string, silent: boolean) {
      worker.postMessage({
        type: 'destroyUnit',
        payload: { unitId, silent }
      });
    },
    bounceUnit(unitId: string, silent: boolean) {
      worker.postMessage({
        type: 'bounceUnit',
        payload: { unitId, silent }
      });
    },
    dealDamageToUnit(unitId: string, amount: number, silent: boolean) {
      worker.postMessage({
        type: 'dealDamage',
        payload: { unitId, amount, silent }
      });
    }
  };

  provide(SANDBOX_INJECTION_KEY, ctx);

  return ctx;
};

export const useSandbox = () => useSafeInject(SANDBOX_INJECTION_KEY);
