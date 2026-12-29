import { GAME_STATUS, type GameId, type GameStatus } from '@game/api';
import { Game, type GameOptions } from '@game/engine/src/game/game';
import { withoutScriptedInputs } from '@game/engine/src/game/scripts/game-script';
import type { Ioserver, IoSocket } from '../io';
import { TypedEventEmitter } from '@game/engine/src/utils/typed-emitter';
import type { EmptyObject } from '@game/shared';
import type { SerializedInput } from '@game/engine/src/input/input-system';
import { GAME_EVENTS } from '@game/engine/src/game/game.events';
import { createGameReplay, type GameReplay } from '@game/engine/src/game/replay';
import type { GameOverReason } from '@game/engine/src/game/game.enums';
import { consoleLogger } from '@game/engine/src/utils/logger';
import type { ClockState } from './clock-manager';
import { TurnTimers } from './turn-timers';
import { EmoteRelay } from './emote-relay';
import { SocketDisposables } from './socket-disposables';
import { RoomMembership, type RoomMember } from './room-membership';
import { attachInputRelay, attachViewer, type SnapshotViewer } from './snapshot-stream';

export type RoomOptions = {
  game: {
    id: GameId;
    status: GameStatus;
    players: Array<{ userId: string }>;
    options: {
      disableTurnTimers: boolean;
      teachingMode: boolean;
    };
  };
  initialState: GameOptions;
};

export const ROOM_EVENTS = {
  ALL_PLAYERS_JOINED: 'allPlayersJoined',
  INPUT_END: 'inputEnd',
  GAME_OVER: 'gameOver',
  CLOCK_TICK: 'clockTick'
} as const;

type RoomEventMap = {
  [ROOM_EVENTS.ALL_PLAYERS_JOINED]: EmptyObject;
  [ROOM_EVENTS.INPUT_END]: SerializedInput[];
  [ROOM_EVENTS.GAME_OVER]: {
    winnerId: string | null;
    reason: GameOverReason;
    elapsedTurns: number;
    replay: GameReplay;
  };
  // wrapped because the emitter stamps an __id on its payload, which must not reach the clients
  [ROOM_EVENTS.CLOCK_TICK]: { clocks: ClockState };
};

export class Room {
  private engine: Game;

  private turnTimers: TurnTimers;

  private disposables = new SocketDisposables();

  private membership: RoomMembership;

  private emotes: EmoteRelay;

  private emitter = new TypedEventEmitter<RoomEventMap>('parallel');

  private engineInitPromise: Promise<void> | null = null;

  private hasStarted = false;

  // set once the engine is initialized: from then on, every member receives the game snapshots
  private isLive = false;

  private streamingSockets = new Set<IoSocket>();

  private isOver = false;

  constructor(
    readonly id: string,
    private io: Ioserver,
    private options: RoomOptions
  ) {
    const playerIds = this.options.game.players.map(p => p.userId);

    // matchmade games never accept scripted inputs, whatever the stored options say
    this.engine = new Game(withoutScriptedInputs(this.options.initialState));
    this.engine.logger.addLogger(consoleLogger);
    this.turnTimers = new TurnTimers(this.engine, {
      playerIds,
      disabled: this.options.game.options.disableTurnTimers
    });
    this.membership = new RoomMembership(this.id, playerIds, this.disposables);
    this.emotes = new EmoteRelay(emote => {
      this.io.in(this.id).emit('emote', emote);
    });
  }

  get disableTurnTimers() {
    return this.options.game.options.disableTurnTimers;
  }

  get teachingMode() {
    return this.options.game.options.teachingMode;
  }

  get on() {
    return this.emitter.on.bind(this.emitter);
  }

  get once() {
    return this.emitter.once.bind(this.emitter);
  }

  initializeEngine() {
    if (!this.engineInitPromise) {
      this.engineInitPromise = this.engine.initialize();
    }
    return this.engineInitPromise;
  }

  async start() {
    if (this.hasStarted) return;
    this.hasStarted = true;

    console.log('[ROOM] Starting room ', this.id);
    await this.initializeEngine();
    console.log('[ROOM] engine initialized ', this.id);

    this.forwardEngineEvents();

    this.isLive = true;
    this.membership.members.forEach(({ socket, member }) => {
      this.startStreaming(socket, member);
    });

    this.turnTimers.onTick(async clockState => {
      await this.emitter.emit(ROOM_EVENTS.CLOCK_TICK, { clocks: clockState });
    });
    this.turnTimers.start();
  }

  async shutdown() {
    await this.engine.shutdown();
    this.turnTimers.shutdown();
    this.disposables.disposeAll();
    this.io.in(this.id).disconnectSockets();
  }

  async join(socket: IoSocket, member: RoomMember) {
    const hasJoined =
      member.type === 'player'
        ? await this.membership.addPlayer(socket)
        : await this.membership.addSpectator(socket, member.viewer);
    if (!hasJoined) return;

    if (this.isLive) {
      this.startStreaming(socket, member);
    }

    const isReady =
      member.type === 'player' &&
      this.membership.isFull &&
      this.options.game.status === GAME_STATUS.WAITING_FOR_PLAYERS;

    if (isReady) {
      await this.emitter.emit(ROOM_EVENTS.ALL_PLAYERS_JOINED, {});
    }
  }

  async leave(socket: IoSocket) {
    await this.membership.remove(socket);
  }

  updateStatus(status: GameStatus) {
    this.options.game.status = status;
  }

  private forwardEngineEvents() {
    this.engine.on(GAME_EVENTS.INPUT_END, async () => {
      await this.emitter.emit(ROOM_EVENTS.INPUT_END, this.engine.inputSystem.serialize());
    });

    // the game is over once the engine recorded the snapshot announcing it, which is the final one.
    // Reacting to the game over event itself would run before that snapshot is taken
    this.engine.on(GAME_EVENTS.NEW_SNAPSHOT, event => {
      const result = this.engine.gamePhaseSystem.result;
      if (this.isOver || !result) return;
      const snapshot = this.engine.snapshotSystem.getOmniscientSnapshotAt(event.data.id);
      if (!snapshot.events.some(e => e.eventName === GAME_EVENTS.GAME_OVER)) return;
      this.isOver = true;

      // not awaited: the engine would wait for the game to be finished and the room destroyed
      // before sending this snapshot to the players
      void this.emitter.emit(ROOM_EVENTS.GAME_OVER, {
        winnerId: result.winners.length > 1 ? null : result.winners[0].id,
        reason: result.reason,
        elapsedTurns: this.engine.turnSystem.elapsedTurns,
        // built now, as finishing the game in convex leads to the room's destruction
        replay: createGameReplay(this.engine)
      });
    });
  }

  private startStreaming(socket: IoSocket, member: RoomMember) {
    // a socket joining while the room goes live can be reached both by start() and join()
    if (this.streamingSockets.has(socket)) return;
    // the socket may have disconnected while join() was waiting
    if (!this.membership.has(socket)) return;

    this.streamingSockets.add(socket);
    this.disposables.add(socket, () => this.streamingSockets.delete(socket));
    this.disposables.add(
      socket,
      attachViewer(this.engine, socket, this.viewerFor(socket, member))
    );

    if (member.type === 'player') {
      this.disposables.add(
        socket,
        attachInputRelay(this.engine, this.turnTimers, socket, socket.data.user.id),
        this.emotes.attach(socket)
      );
    }
  }

  private viewerFor(socket: IoSocket, member: RoomMember): SnapshotViewer {
    // in teaching mode, every hand is revealed to everyone
    if (this.teachingMode) return { kind: 'omniscient' };
    if (member.type === 'spectator') return member.viewer;
    return { kind: 'player', playerId: socket.data.user.id };
  }
}
