import { defaultConfig, type Config } from '../config';
import { InputSystem, type SerializedInput } from '../input/input-system';
import type { Player, PlayerOptions } from '../player/player.entity';
import { VFXSystem } from './systems/vfx.system';
import { TypedSerializableEventEmitter } from '../utils/typed-emitter';
import { type BetterOmit, type IndexedRecord, type Serializable } from '@game/shared';
import {
  GameSnapshotSystem,
  type GameStateSnapshot,
  type PatchBasedSnapshotDiff,
  type SerializedOmniscientState,
  type SerializedPlayerState
} from './systems/game-snapshot.system';
import { PlayerSystem } from '../player/player.system';
import { GAME_EVENTS, GameReadyEvent, type GameEventMap } from './game.events';
import { GamePhaseSystem } from './systems/game-phase.system';
import { modifierIdFactory } from '../modifier/modifier.entity';
import { CardSystem } from '../card/card.system';
import type { CardBlueprint } from '../card/card-blueprint';
import { GameInteractionSystem } from './systems/game-interaction.system';
import { BoardSystem } from '../board/board.system';
import { GAME_PHASES } from './game.enums';
import { TurnSystem } from './systems/turn.system';
import { CARDS_DICTIONARY } from '../card/sets';
import { generateRandomString } from '../utils/utils';
import { CombatSystem } from './systems/combat.system';
import { EffectChainSystem } from './systems/effect-chain.system';
import { ScoringSystem } from './systems/scoring.system';
import { Logger } from '../utils/logger';
import { WinConditionsDictionary, type WinConditionKey } from './victory-conditions';
import type { GameScript, GameScriptRegistry } from './scripts/game-script';
import { BUILT_IN_SCRIPTS } from './scripts/built-in-scripts';
import { AIEvaluationSystem } from '../ai/ai-evaluation.system';
import { RngSystem } from '../rng/rng.system';

export type GameOptions = {
  id: string;
  rngSeed: string;
  history?: SerializedInput[];
  overrides: Partial<{
    cardPool: IndexedRecord<CardBlueprint, 'id'>;
    config: Partial<Config>;
    winConditionKey: WinConditionKey;
  }>;
  isSimulation?: boolean;
  players: [PlayerOptions, PlayerOptions];
  enableSnapshots?: boolean;
  // extra scripts for the runScript input, on top of the built-in ones. A replay must be given the same scripts.
  scripts?: GameScriptRegistry;
};

export type SerializedGame = {
  initialState: BetterOmit<GameOptions, 'overrides' | 'scripts'>;
  history: SerializedInput[];
};

export class Game implements Serializable<SerializedGame> {
  readonly id: string;

  private readonly emitter = new TypedSerializableEventEmitter<GameEventMap>();

  readonly config: Config;

  readonly rngSystem = new RngSystem(this);

  readonly inputSystem = new InputSystem(this);

  readonly snapshotSystem = new GameSnapshotSystem(this);

  readonly playerSystem = new PlayerSystem(this);

  readonly gamePhaseSystem = new GamePhaseSystem(this);

  readonly cardSystem = new CardSystem(this);

  readonly boardSystem = new BoardSystem(this);

  readonly turnSystem = new TurnSystem(this);

  readonly combatSystem = new CombatSystem(this);

  readonly scoringSystem = new ScoringSystem(this);

  readonly effectChainSystem = new EffectChainSystem(this);

  readonly vfxSystem = new VFXSystem(this);

  // readonly unitSystem = new UnitSystem(this);

  // readonly interactableSystem = new InteractableSystem(this);

  readonly interaction = new GameInteractionSystem(this);

  readonly aiEvaluation = new AIEvaluationSystem();

  readonly isSimulation: boolean;

  readonly logger = new Logger();

  readonly modifierIdFactory = modifierIdFactory();

  readonly cardPool: IndexedRecord<CardBlueprint, 'id'>;

  private readonly scripts: GameScriptRegistry;

  isInitialized = false;

  isInitializing = false;

  constructor(readonly options: GameOptions) {
    this.id = options.id;
    this.config = Object.assign({}, defaultConfig, options.overrides.config);
    this.isSimulation = options.isSimulation ?? false;
    this.cardPool = options.overrides.cardPool ?? CARDS_DICTIONARY;
    this.scripts = this.buildScriptRegistry(options.scripts ?? {});
  }

  private buildScriptRegistry(customScripts: GameScriptRegistry): GameScriptRegistry {
    const duplicate = Object.keys(customScripts).find(id =>
      Object.hasOwn(BUILT_IN_SCRIPTS, id)
    );
    if (duplicate) {
      throw new Error(`Script "${duplicate}" would replace a built-in script`);
    }
    return { ...BUILT_IN_SCRIPTS, ...customScripts };
  }

  getScript(scriptId: string): GameScript | undefined {
    return Object.hasOwn(this.scripts, scriptId) ? this.scripts[scriptId] : undefined;
  }

  get winCondition() {
    const key =
      this.options.overrides.winConditionKey ?? this.config.DEFAULT_WIN_CONDITION_KEY;
    return WinConditionsDictionary[key];
  }

  async initialize() {
    if (this.isInitialized) return;
    if (this.isInitializing) return;
    this.isInitializing = true;

    const start = performance.now();
    let now = start;

    this.rngSystem.initialize({ seed: this.options.rngSeed });
    this.logger.log(`RNG initialized in ${(performance.now() - now).toFixed(0)}ms`);
    now = performance.now();

    this.cardSystem.initialize({ cardPool: this.cardPool });
    this.logger.log(
      `Card system initialized in ${(performance.now() - now).toFixed(0)}ms`
    );
    now = performance.now();

    await this.playerSystem.initialize({
      players: this.options.players
    });
    this.logger.log(
      `Player system initialized in ${(performance.now() - now).toFixed(0)}ms`
    );
    now = performance.now();

    this.snapshotSystem.initialize({ enabled: this.options.enableSnapshots ?? true });
    this.logger.log(
      `Snapshot system initialized in ${(performance.now() - now).toFixed(0)}ms`
    );
    now = performance.now();

    await this.boardSystem.initialize();
    this.logger.log(
      `Board system initialized in ${(performance.now() - now).toFixed(0)}ms`
    );
    now = performance.now();

    this.interaction.initialize();
    this.logger.log(
      `Interaction system initialized in ${(performance.now() - now).toFixed(0)}ms`
    );
    now = performance.now();

    this.effectChainSystem.initialize();
    this.logger.log(
      `Effect chain system initialized in ${(performance.now() - now).toFixed(0)}ms`
    );
    now = performance.now();

    await this.gamePhaseSystem.initialize();
    this.logger.log(
      `Game phase system initialized in ${(performance.now() - now).toFixed(0)}ms`
    );
    now = performance.now();

    await this.turnSystem.initialize();
    this.logger.log(
      `Turn system initialized in ${(performance.now() - now).toFixed(0)}ms`
    );
    now = performance.now();

    this.inputSystem.initialize();
    this.logger.log(
      `Input system initialized in ${(performance.now() - now).toFixed(0)}ms`
    );
    now = performance.now();

    await this.combatSystem.initialize();
    this.logger.log(
      `Combat system initialized in ${(performance.now() - now).toFixed(0)}ms`
    );
    now = performance.now();

    await this.emit(GAME_EVENTS.READY, new GameReadyEvent({}));
    await this.gamePhaseSystem.startGame();
    // the opening mulligan runs in the input queue: the history starts once it waits for the players
    await this.inputSystem.untilSettled();
    this.logger.log(`Input system settled in ${(performance.now() - now).toFixed(0)}ms`);
    now = performance.now();
    if (this.options.history) {
      await this.inputSystem.applyHistory(this.options.history);
    }
    this.logger.log(`History applied in ${(performance.now() - now).toFixed(0)}ms`);
    now = performance.now();
    await this.snapshotSystem.takeSnapshot();
    this.logger.log(`Snapshot taken in ${(performance.now() - now).toFixed(0)}ms`);
    this.logger.log(
      `%cGame ${this.id} initialized in ${(performance.now() - start).toFixed(0)}ms`,
      'color: blue; font-weight: bold;'
    );
    this.isInitialized = true;
  }

  serialize() {
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { overrides, scripts, ...options } = this.options;
    return {
      initialState: options,
      history: this.inputSystem.serialize()
    };
  }

  get on() {
    return this.emitter.on.bind(this.emitter);
  }

  get once() {
    return this.emitter.once.bind(this.emitter);
  }

  get off() {
    return this.emitter.off.bind(this.emitter);
  }

  get activePlayers() {
    if (this.effectChainSystem.currentChain) {
      return [this.effectChainSystem.currentChain.currentPlayer];
    }
    return this.interaction.getContext().ctx.players;
  }

  onActivePlayerChange(cb: (players: Player[]) => void) {
    let currentIds = this.activePlayers.map(p => p.id);
    this.on(GAME_EVENTS.NEW_SNAPSHOT, () => {
      const newActivePlayers = this.activePlayers;
      const newIds = newActivePlayers.map(p => p.id);

      const hasChanged =
        currentIds.length !== newIds.length ||
        currentIds.some((id, index) => id !== newIds[index]);

      if (hasChanged) {
        cb(newActivePlayers);
        currentIds = newIds;
      }
    });
  }

  onTurnStart(cb: () => void) {
    this.on(GAME_EVENTS.TURN_START, cb);
  }

  subscribeOmniscient(cb: (snapshot: GameStateSnapshot<PatchBasedSnapshotDiff>) => void) {
    return this.on(GAME_EVENTS.NEW_SNAPSHOT, e =>
      cb(this.snapshotSystem.getOmniscientPatchDiffSnapshotAt(e.data.id))
    );
  }

  subscribeForPlayer(
    id: string,
    cb: (snapshot: GameStateSnapshot<PatchBasedSnapshotDiff>) => void
  ) {
    return this.on(GAME_EVENTS.NEW_SNAPSHOT, e =>
      cb(this.snapshotSystem.getPlayerPatchDiffSnapshotAt(id, e.data.id))
    );
  }

  subscribeOmniscientState(
    cb: (snapshot: GameStateSnapshot<SerializedOmniscientState>) => void
  ) {
    return this.on(GAME_EVENTS.NEW_SNAPSHOT, e =>
      cb(this.snapshotSystem.getOmniscientSnapshotAt(e.data.id))
    );
  }

  subscribePlayerState(
    id: string,
    cb: (snapshot: GameStateSnapshot<SerializedPlayerState>) => void
  ) {
    return this.on(GAME_EVENTS.NEW_SNAPSHOT, e =>
      cb(this.snapshotSystem.getSnapshotForPlayerAt(id, e.data.id))
    );
  }

  async emit<TEventName extends keyof GameEventMap & string>(
    eventName: TEventName,
    eventArg: GameEventMap[TEventName]
  ) {
    await this.emitter.emit(eventName, eventArg);
  }

  dispatch(input: SerializedInput) {
    if (this.gamePhaseSystem.getState() === GAME_PHASES.GAME_END) return;
    return this.inputSystem.dispatch(input);
  }

  shutdown() {
    this.emitter.removeAllListeners();
  }

  async clone(id: string) {
    const game = new Game({
      ...this.options,
      id: `simulation_${id}`,
      history: this.inputSystem.serialize()
    });
    game.logger.addLogger(this.logger);
    await game.initialize();

    return game;
  }

  async simulateDispatch(playerId: string, input: SerializedInput) {
    const game = await this.clone(generateRandomString(8));
    await game.dispatch(input);
    await game.snapshotSystem.takeSnapshot();

    return game.snapshotSystem.getLatestSnapshotForPlayer(playerId);
  }
}
