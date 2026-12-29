import { useAuth } from '@/auth/composables/useAuth';
import { type GameId, type UserId } from '@game/api';
import type {
  GameStateSnapshot,
  PatchBasedSnapshotDiff
} from '@game/engine/src/game/systems/game-snapshot.system';
import { until } from '@vueuse/core';
import type { SentEmote } from './useEmotes';
import { io, type Socket } from 'socket.io-client';
import type { ResyncPayload } from '@game/engine/src/client/client';
import type { PlayerClockState } from './useGameSocket';

export type ServerToClientEvents = {
  gameInitialState: (data: ResyncPayload) => void;
  gameSnapshot: (snapshot: GameStateSnapshot<PatchBasedSnapshotDiff>) => void;
  error: (message: string) => void;
  clockUpdate: (clocks: Record<UserId, PlayerClockState>) => void;
  emote: (emote: SentEmote) => void;
};

export type ClientToServerEvents = {
  join: (data: {
    gameId: string;
    type: 'spectator' | 'player';
    playerId?: string;
  }) => void;
  gameResync: (ack: (data: ResyncPayload) => void) => void;
};

// watchedPlayerId: the player whose side to watch
export const useSpectatorSocket = (gameId: GameId, watchedPlayerId: UserId) => {
  const auth = useAuth();

  const socket = shallowRef(
    io(import.meta.env.VITE_GAME_SERVER_URL, {
      transports: ['websocket'],
      upgrade: false,
      auth: cb => {
        cb({ sessionId: auth.sessionId.value });
      },
      autoConnect: false
    })
  ) as Ref<Socket<ServerToClientEvents, ClientToServerEvents>>;

  // the watch page only mounts once the game server has created the room, so it can be joined right away.
  // joining on every connection puts the spectator back in the game after a reconnection
  socket.value.on('connect', () => {
    socket.value.emit('join', {
      gameId,
      type: 'spectator',
      playerId: watchedPlayerId
    });
  });
  socket.value.on('connect_error', err => {
    console.log('socket connect error', err);
  });
  socket.value.on('error', err => {
    console.log('socket error', err);
  });

  until(auth.sessionId)
    .toBeTruthy()
    .then(() => {
      socket.value.connect();
    });

  onUnmounted(() => {
    socket.value.disconnect();
  });

  return socket;
};
