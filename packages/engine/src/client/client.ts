import { type EmptyObject, type MaybePromise, type Values } from '@game/shared';
import type { InputDispatcher, SerializedInput } from '../input/input-system';
import type {
  GameStateSnapshot,
  PatchBasedSnapshotDiff
} from '../game/systems/game-snapshot.system';
import type {
  SerializedOmniscientState,
  SerializedPlayerState
} from '../game/systems/game-serializer';
import { ModifierViewModel } from './view-models/modifier.model';
import { CardViewModel } from './view-models/card.model';
import { PlayerViewModel } from './view-models/player.model';
import { FxController } from './controllers/fx-controller';
import {
  ClientStateController,
  type GameClientState
} from './controllers/state-controller';
import { UiController } from './controllers/ui-controller';
import { TypedEventEmitter } from '../utils/typed-emitter';
import type { AbilityViewModel } from './view-models/ability.model';
import type { BoardSpaceViewModel } from './view-models/board-space.model';
import { EFFECT_CHAIN_STATES } from '../game/effect-chain';
import { OptimisticStateManager } from './controllers/optimistic-state.controller';
import { GAME_PHASES } from '../game/game.enums';
import { Logger } from '../utils/logger';
import { hashValue } from '../utils/state-hash';
import type { SerializedStarEvent } from '../game/game.events';

export const GAME_TYPES = {
  LOCAL: 'local',
  ONLINE: 'online'
} as const;

export type GameType = Values<typeof GAME_TYPES>;

export type GameStateEntities = Record<
  string,
  | PlayerViewModel
  | CardViewModel
  | ModifierViewModel
  | AbilityViewModel
  | BoardSpaceViewModel
>;

export type OnSnapshotUpdateCallback = (
  snapshot: GameStateSnapshot<PatchBasedSnapshotDiff>
) => MaybePromise<void>;

export type ResyncPayload = {
  snapshot: GameStateSnapshot<SerializedOmniscientState | SerializedPlayerState>;
  history: SerializedInput[];
  // every event since the start of the game, see GameSnapshotSystem.getEventLogForPlayer
  events?: SerializedStarEvent[];
};

export type NetworkAdapter = {
  dispatch: InputDispatcher;
  subscribe(cb: OnSnapshotUpdateCallback): void;
  // fetches the latest full state for this client, used when its patched state can't be trusted anymore
  resync: () => Promise<ResyncPayload>;
};

export type FxAdapter = {
  onDeclarePlayCard: (card: CardViewModel, client: GameClient) => MaybePromise<void>;
  onCancelPlayCard: (card: CardViewModel, client: GameClient) => MaybePromise<void>;
};

export type GameClientOptions = {
  networkAdapter: NetworkAdapter;
  fxAdapter: FxAdapter;
  gameType: GameType;
  playerId: string;
  isSpectator: boolean;
};

export class GameClient {
  readonly fx = new FxController();

  readonly stateManager: ClientStateController;

  readonly optimisticStateManager: OptimisticStateManager;

  readonly ui: UiController;

  readonly networkAdapter: NetworkAdapter;

  readonly fxAdapter: FxAdapter;

  readonly gameType: GameType;

  private initialState!: SerializedOmniscientState | SerializedPlayerState;

  playerId: string;

  private lastSnapshotId = -1;

  private snapshots = new Map<number, GameStateSnapshot<PatchBasedSnapshotDiff>>();

  private _isPlayingFx = false;

  public isReady = false;

  private _processingUpdate = false;

  private queue: Array<GameStateSnapshot<PatchBasedSnapshotDiff>> = [];

  // the client can be initialized several times (tutorial retries, sandbox resets...)
  // but must only subscribe to the network once, or it would receive every snapshot multiple times
  private isSubscribedToNetwork = false;

  // while waiting for a full state, incoming snapshots are dropped: the full state will include them
  private isResyncing = false;

  // goes up each time the client is initialized
  private initializations = 0;

  history: SerializedInput[] = [];

  // every event that happened before the snapshot the client was initialized with
  pastEvents: SerializedStarEvent[] = [];

  private emitter = new TypedEventEmitter<{
    initialized: { pastEvents: SerializedStarEvent[] };
    update: EmptyObject;
    updateCompleted: GameStateSnapshot<PatchBasedSnapshotDiff>;
  }>('sequential');

  readonly logger = new Logger();

  readonly isSpectator: boolean = false;

  constructor(options: GameClientOptions) {
    this.networkAdapter = options.networkAdapter;
    this.fxAdapter = options.fxAdapter;
    this.stateManager = new ClientStateController(this);
    this.optimisticStateManager = new OptimisticStateManager(this);
    this.ui = new UiController(this);
    this.gameType = options.gameType;
    this.playerId = options.playerId;
    this.isSpectator = options.isSpectator;

    this.cancelInteraction = this.cancelInteraction.bind(this);
  }

  get nextSnapshotId() {
    return this.lastSnapshotId + 1;
  }

  get isPlayingFx() {
    return this._isPlayingFx;
  }

  /** Everything that happened in the game has been shown. */
  get isUpToDate() {
    return (
      this.isReady &&
      !this._isPlayingFx &&
      !this._processingUpdate &&
      this.queue.length === 0
    );
  }

  get state() {
    return this.stateManager.state;
  }

  inspect() {
    this.logger.log(this);
  }

  private async processQueue() {
    if (!this.isReady) {
      this.logger.warn('Waiting for game client to be ready to process queue...');
      return;
    }
    if (this._processingUpdate || this.queue.length === 0) {
      this.logger.warn(
        'Already processing updates or queue is empty, skipping processing.'
      );
      return;
    }

    this._processingUpdate = true;

    while (this.queue.length > 0) {
      const snapshot = this.queue.shift();
      await this.update(snapshot!);
    }

    this._processingUpdate = false;
  }

  getActivePlayerIds() {
    if (
      this.stateManager.state.effectChain &&
      this.stateManager.state.effectChain.state === EFFECT_CHAIN_STATES.BUILDING
    ) {
      return [this.stateManager.state.effectChain.player];
    }
    return this.stateManager.state.interaction.ctx.players;
  }

  // whether this client can act right now: a spectator never can, even watching an active player's side
  isActive() {
    if (this.isSpectator) return false;
    return this.getActivePlayerIds().includes(this.playerId);
  }

  private subscribeToNetwork() {
    if (this.isSubscribedToNetwork) return;
    this.isSubscribedToNetwork = true;
    this.networkAdapter.subscribe(async snapshot => {
      if (snapshot.kind === 'state') {
        this.logger.debug(`Snapshot Update: ${snapshot.id}`, {
          state: snapshot.state,
          events: snapshot.events
        });
      } else {
        this.logger.debug(`Snapshot Update: ${snapshot.id}`, {
          events: snapshot.events
        });
      }

      if (this.isResyncing) return;
      this.queue.push(snapshot);
      if (this._processingUpdate || !this.isReady) return;
      await this.processQueue();
    });
  }

  async initialize(
    snapshot: GameStateSnapshot<SerializedOmniscientState | SerializedPlayerState>,
    history: SerializedInput[] = [],
    pastEvents: SerializedStarEvent[] = []
  ) {
    this.logger.debug('Initializing Game Client', 'Initial Snapshot:', snapshot);

    this.isReady = false;
    this.initializations++;
    this.history = history;
    this.pastEvents = pastEvents;
    this.lastSnapshotId = -1;
    this.snapshots.clear();
    this.queue = [];
    this.subscribeToNetwork();
    if (snapshot.kind === 'error') {
      throw new Error('Cannot initialize client with error snapshot');
    }

    this.lastSnapshotId = snapshot.id;
    this.initialState = snapshot.state;

    this.stateManager.initialize(snapshot.state);

    this.isReady = true;
    await this.emitter.emit('initialized', { pastEvents });
    if (this.queue.length > 0) {
      await this.processQueue();
    }
  }

  private async resync(reason: string) {
    if (this.isResyncing) return;
    this.logger.warn(`Resyncing game state: ${reason}`);
    this.isResyncing = true;
    this.queue = [];

    try {
      const previousEntities = this.stateManager.serializeEntities();
      const { snapshot, history, events } = await this.networkAdapter.resync();
      if (snapshot.kind === 'state') {
        this.logDivergedEntities(previousEntities, snapshot.state.entities);
      }
      await this.initialize(snapshot, history, events);
      await this.emitter.emit('update', {});
    } catch (err) {
      this.logger.error('Failed to resync game state', err);
    } finally {
      this.isResyncing = false;
    }
  }

  // helps tracking down what causes the client state to drift from the server's.
  // the server state may be a few snapshots ahead, so some listed entities may just have changed since
  private logDivergedEntities(
    clientEntities: Record<string, unknown>,
    serverEntities: Record<string, unknown>
  ) {
    const ids = new Set([...Object.keys(clientEntities), ...Object.keys(serverEntities)]);
    const diverged = [...ids].filter(
      id => hashValue(clientEntities[id]) !== hashValue(serverEntities[id])
    );
    this.logger.warn(
      'Diverged entities',
      diverged.map(id => ({ id, client: clientEntities[id], server: serverEntities[id] }))
    );
  }

  triggerStateUpdate() {
    void this.emitter.emit('update', {});
  }

  async update(snapshot: GameStateSnapshot<PatchBasedSnapshotDiff>) {
    if (snapshot.id <= this.lastSnapshotId) {
      this.logger.warn(
        `Stale snapshot, latest is ${this.lastSnapshotId}, received is ${snapshot.id}. skipping`
      );
      return;
    }

    if (snapshot.id > this.nextSnapshotId) {
      this.logger.warn(
        `Missing snapshots, latest is ${this.lastSnapshotId}, received is ${snapshot.id}`
      );
      return await this.resync('missing snapshots');
    }

    this.lastSnapshotId = snapshot.id;

    // a reconnection can bring a full state while the events are playing: this snapshot is part of it,
    // and must not be applied on top
    const initialization = this.initializations;
    const isOutdated = () => initialization !== this.initializations;

    try {
      this._isPlayingFx = true;
      const isStateSnapshot = snapshot.kind === 'state';
      if (isStateSnapshot) {
        this.stateManager.preupdate(snapshot.state);
      }

      this.fx.beginSnapshot(snapshot.events);
      try {
        for (const event of snapshot.events) {
          if (isOutdated()) break;
          await this.stateManager.onEvent(event);
          await this.ui.onEvent(event);
          await this.optimisticStateManager.onEvent(event);
          await this.fx.emit(event.eventName, event.event);
          await this.emitter.emit('update', {});
        }
        await this.fx.waitForHeld();
      } finally {
        this.fx.endSnapshot();
      }
      this._isPlayingFx = false;
      if (isOutdated()) return;

      if (isStateSnapshot) {
        this.stateManager.update(snapshot.state);
        if (snapshot.hash && this.stateManager.hash !== snapshot.hash) {
          return await this.resync(`state hash mismatch on snapshot ${snapshot.id}`);
        }
        this.optimisticStateManager.onUpdate();
      }

      this.ui.update();
      this.snapshots.set(snapshot.id, snapshot);
      await this.emitter.emit('update', {});
      await this.emitter.emit('updateCompleted', snapshot);
    } catch (err) {
      this.logger.error(`Error processing snapshot ${snapshot.id}`, err);
    }
  }

  // called every time the client is (re)initialized: first load, resync, sandbox rewind, tutorial retry...
  onInitialized(cb: (payload: { pastEvents: SerializedStarEvent[] }) => void) {
    this.emitter.on('initialized', cb);
    return () => this.emitter.off('initialized', cb);
  }

  onUpdate(cb: () => void) {
    this.emitter.on('update', cb);
    return () => this.emitter.off('update', cb);
  }

  onUpdateCompleted(
    cb: (snapshot: GameStateSnapshot<PatchBasedSnapshotDiff>) => void,
    options?: { once?: boolean }
  ) {
    if (options?.once) {
      this.emitter.once('updateCompleted', cb);
    } else {
      this.emitter.on('updateCompleted', cb);
    }

    return () => this.emitter.off('updateCompleted', cb);
  }

  waitUntil(predicate: (state: GameClientState) => boolean) {
    return new Promise<void>(resolve => {
      const check = () => {
        if (predicate(this.state)) {
          resolve();
          this.emitter.off('updateCompleted', check);
        }
      };
      check();
      this.emitter.on('updateCompleted', check);
    });
  }

  dispatch(input: SerializedInput) {
    if (this.isSpectator) return;

    this.history.push(input);
    return this.networkAdapter.dispatch(input);
  }

  declarePlayCard(card: CardViewModel) {
    if (this.isSpectator) return;
    this.optimisticStateManager.startPlayingCard(card.id);
    this.dispatch({
      type: 'declarePlayCard',
      payload: {
        id: card.id,
        playerId: this.playerId
      }
    });
  }

  cancelInteraction() {
    if (this.state.phase.state === GAME_PHASES.PLAY_CARD) {
      const card = this.stateManager.getCard(this.state.phase.ctx.card)!;
      void this.fxAdapter.onCancelPlayCard(card, this);
    }
    this.dispatch({
      type: 'cancelInteraction',
      payload: { playerId: this.playerId }
    });
  }

  cancelPlayingCard() {
    const phase = this.state.phase;
    if (phase.state !== GAME_PHASES.PLAY_CARD) return;

    const card = this.stateManager.getCard(this.state.phase.ctx.card)!;
    void this.fxAdapter.onCancelPlayCard(card, this);

    this.dispatch({
      type: 'cancelPlayingCard',
      payload: { playerId: this.playerId }
    });
  }

  commitCardSelection() {
    this.dispatch({
      type: 'commitCardSelection',
      payload: {
        playerId: this.playerId
      }
    });
  }

  commitRearrangeCards(buckets: Array<{ id: string; cards: string[] }>) {
    this.dispatch({
      type: 'commitRearrangeCards',
      payload: {
        playerId: this.playerId,
        buckets
      }
    });
  }

  pass() {
    this.dispatch({
      type: 'pass',
      payload: {
        playerId: this.playerId
      }
    });
  }

  levelUp() {
    this.dispatch({
      type: 'levelUp',
      payload: {
        playerId: this.playerId
      }
    });
  }

  chooseCards(indices: number[]) {
    this.optimisticStateManager.chooseCards(this.playerId, indices);
    this.dispatch({
      type: 'chooseCards',
      payload: {
        playerId: this.playerId,
        indices
      }
    });
  }

  chooseChainEffect(effectId: string) {
    this.dispatch({
      type: 'chooseChainEffects',
      payload: {
        playerId: this.playerId,
        id: effectId
      }
    });
  }

  answerQuestion(id: string) {
    this.dispatch({
      type: 'answerQuestion',
      payload: {
        playerId: this.playerId,
        id
      }
    });
  }

  surrender() {
    this.dispatch({
      type: 'surrender',
      payload: {
        playerId: this.playerId
      }
    });
  }

  commitSpaceSelection() {
    this.dispatch({
      type: 'commitSpaceSelection',
      payload: {
        playerId: this.playerId
      }
    });
  }

  declareRetaliation() {
    this.dispatch({
      type: 'declareRetaliation',
      payload: {
        playerId: this.playerId
      }
    });
  }

  score(minionId: string) {
    this.dispatch({
      type: 'score',
      payload: {
        playerId: this.playerId,
        minionId
      }
    });
  }
}
