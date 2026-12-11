import { Server, Socket } from 'socket.io';
import type {
  GameStateSnapshot,
  PatchBasedSnapshotDiff,
  SerializedOmniscientState,
  SerializedPlayerState
} from '@game/engine/src/game/systems/game-snapshot.system';
import type { SerializedInput } from '@game/engine/src/input/input-system';
import type { SerializedStarEvent } from '@game/engine/src/game/game.events';
import type { HttpServer } from './http';
import type { ClockState } from './room/clock-manager';

type SocketData = {
  user: any;
  sessionId: string;
};

type FullGameState = {
  snapshot: GameStateSnapshot<SerializedPlayerState | SerializedOmniscientState>;
  history: SerializedInput[];
  // every event since the start of the game, so the client can rebuild its battle log
  events: SerializedStarEvent[];
};

export type EmittedEvents = {
  gameInitialState: (data: FullGameState) => void;
  gameSnapshot: (snapshot: GameStateSnapshot<PatchBasedSnapshotDiff>) => void;
  clockUpdate: (clocks: ClockState) => void;
  error: (message: string) => void;
};

export type ReceivedEvents = {
  // playerId: for spectators, the friend whose side they want to watch
  join: (data: { gameId: string; type: 'spectator' | 'player'; playerId?: string }) => void;
  gameInput: (input: SerializedInput) => void;
  // the client lost track of the game state and needs the full current state
  gameResync: (ack: (data: FullGameState) => void) => void;
};

export type Ioserver = Server<
  ReceivedEvents,
  EmittedEvents,
  Record<string, never>,
  SocketData
>;

export type IoSocket = Socket<
  ReceivedEvents,
  EmittedEvents,
  Record<string, never>,
  SocketData
>;

export const io = ({ http }: { http: HttpServer }) => {
  const ioServer: Ioserver = new Server(http, {
    cors: {
      origin: '*',
      methods: ['GET', 'POST']
    }
  });

  return ioServer;
};
