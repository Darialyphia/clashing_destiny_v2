import { useSafeInject } from '@/shared/composables/useSafeInject';
import {
  GameClient,
  type GameClientOptions
} from '@game/engine/src/client/client';
import type {
  FXEvent,
  FXEventMap
} from '@game/engine/src/client/controllers/fx-controller';
import type { CardViewModel } from '@game/engine/src/client/view-models/card.model';
import type { PlayerViewModel } from '@game/engine/src/client/view-models/player.model';
import { isDefined, type MaybePromise, type Nullable } from '@game/shared';
import type { InjectionKey, Ref } from 'vue';
import { gameStateRef } from './gameStateRef';
import { consoleLogger } from '@game/engine/src/utils/logger';

type GameClientContext = { client: Ref<GameClient>; playerId: Ref<string> };

const GAME_CLIENT_INJECTION_KEY = Symbol(
  'game-client'
) as InjectionKey<GameClientContext>;

export const provideGameClient = (options: GameClientOptions) => {
  const client = ref(new GameClient(options)) as Ref<GameClient>;
  client.value.logger.addLogger(consoleLogger);
  // in a hidden tab, animations and timers are paused: the game moves on without them
  client.value.fx.skipWhen = () => document.visibilityState === 'hidden';
  client.value.onUpdate(async () => {
    triggerRef(client);
  });

  const playerId = ref(client.value.playerId);
  watch(playerId, newPlayerId => {
    client.value.playerId = newPlayerId;
  });

  provide(GAME_CLIENT_INJECTION_KEY, { client, playerId });

  return { client, playerId };
};

export const useGameClient = () => {
  return useSafeInject(GAME_CLIENT_INJECTION_KEY);
};

export const useGameState = () => {
  const { client } = useGameClient();

  return computed(() => client.value.stateManager.state);
};

export const useGameUi = () => {
  const { client } = useGameClient();

  return gameStateRef(() => client.value.ui);
};

export const useEntity = <T>(entityId: MaybeRef<string>) => {
  return gameStateRef(state => {
    return state.entities[unref(entityId)] as T;
  });
};

export const useMaybeEntity = <T>(entityId: MaybeRef<Nullable<string>>) => {
  return gameStateRef(state => {
    const id = unref(entityId);
    if (!isDefined(id)) return null;

    return state.entities[id] as T;
  });
};

export const useEntities = <T>(entityIds: MaybeRef<string[]>) => {
  const state = useGameState();
  return computed(() => {
    const ids = unref(entityIds);
    return ids.map(id => {
      const entity = state.value.entities[id];
      if (!entity) {
        throw new Error(`Entity with ID ${id} not found in the game state.`);
      }
      return entity as unknown as T;
    });
  });
};

export const usePlayer = (playerId: MaybeRef<string>) => {
  return useEntity<PlayerViewModel>(playerId);
};

export const usePlayers = () => {
  const state = useGameState();
  return computed(() => {
    return state.value.players.map(
      id => state.value.entities[id] as PlayerViewModel
    );
  });
};

export const usePlayer1 = () => {
  const players = usePlayers();

  return computed(() => players.value.find(p => p.isPlayer1)!);
};

export const useCard = (cardId: MaybeRef<string>) => {
  return useEntity<CardViewModel>(cardId);
};

/**
 * Runs `handler` when the fx event plays.
 * By default the handler is skipped while the game is in a hidden tab (see FxController.isSkipping):
 * it must then only animate or play sounds, as the state is up to date without it.
 * Pass `essential` for a handler that must always run, like one opening a modal; it should not wait on an animation.
 */
export const useFxEvent = <T extends FXEvent>(
  name: T,
  handler: (eventArg: FXEventMap[T]) => MaybePromise<void>,
  options: { essential?: boolean } = {}
) => {
  const { client } = useGameClient();

  const unsub = client.value.fx.on(name, eventArg => {
    if (client.value.fx.isSkipping && !options.essential) return;
    return handler(eventArg);
  });

  onUnmounted(unsub);

  return unsub;
};

export const useMyPlayer = () => {
  const state = useGameState();
  const { playerId } = useGameClient();
  return computed(() => {
    return state.value.entities[playerId.value] as PlayerViewModel;
  });
};

export const useOpponentPlayer = () => {
  const state = useGameState();
  const { playerId } = useGameClient();
  const opponentId = computed(() => {
    return state.value.players.find(id => id !== playerId.value)!;
  });
  return computed(() => {
    return state.value.entities[opponentId.value] as PlayerViewModel;
  });
};
