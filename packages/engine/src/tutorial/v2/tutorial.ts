import {
  assert,
  waitFor,
  type AnyObject,
  type JSONObject,
  type MaybePromise,
  type Nullable,
  type Values
} from '@game/shared';
import { Game, type GameOptions } from '../../game/game';
import type { GameClient } from '../../client/client';
import type { SerializedInput } from '../../input/input-system';
import type {
  GameStateSnapshot,
  PatchBasedSnapshotDiff,
  SerializedOmniscientState
} from '../../game/systems/game-snapshot.system';
import { GAME_EVENTS } from '../../game/game.events';
import { INTERACTION_STATES } from '../../game/game.enums';
import { consoleLogger, Logger } from '../../utils/logger';
import type { BoardRow } from '../../board/board-space.entity';
import type { AnyCard } from '../../card/entities/card.entity';
import type { BUILT_IN_SCRIPTS } from '../../game/scripts/built-in-scripts';
import { watchGoals } from './tutorial-goals';

export const TUTORIAL_STATUSES = {
  NOT_STARTED: 'not_started',
  IN_PROGRESS: 'in_progress',
  FAILED: 'failed',
  COMPLETED: 'completed'
} as const;

export type TutorialStatus = Values<typeof TUTORIAL_STATUSES>;

// eslint-disable-next-line @typescript-eslint/ban-types
export type TutorialScriptId = keyof typeof BUILT_IN_SCRIPTS | (string & {});

/**
 * Inputs dispatched for player 2, the opponent the mission scripts.
 * Like ctx.script, they skip the step's input validation.
 * Playing a card waits for its position and targets: don't await playCard before selecting them.
 */
export type TutorialOpponentActions = {
  playCard(cardId: string): Promise<void>;
  selectSpace(spaceId: string): Promise<void>;
  selectCard(cardId: string): Promise<void>;
  chooseCards(indices: number[]): Promise<void>;
  move(cardId: string, zone: BoardRow, index: number): Promise<void>;
  score(minionId: string): Promise<void>;
  attack(attackerId: string, targetId: string): Promise<void>;
  pass(): Promise<void>;
};

/**
 * A short objective line for free play, such as "Have more influence than Kaleos when the turn ends".
 * Client UI state, not game state: a step sets it in its setup, so a retry restores it.
 */
export type TutorialObjectiveActions = {
  show(text: string): void;
  update(text: string): void;
  hide(): void;
};

export type TutorialContext<T extends AnyObject = AnyObject> = {
  game: Game;
  client: GameClient;
  status: TutorialStatus;
  retryCount: number;
  currentStep: TutorialStep<T>;
  meta: T;
  next: () => Promise<void>;
  /**
   * Mission code changes the game only through ctx.script and ctx.opponent: they dispatch inputs,
   * which are recorded, so retrying a step replays them. Changing the game any other way breaks retries.
   * Called while another input resolves (in a step's setup, for instance), the input runs right after it:
   * awaiting it doesn't mean it has run yet.
   */
  script: (scriptId: TutorialScriptId, args?: JSONObject) => Promise<void>;
  opponent: TutorialOpponentActions;
  objective: TutorialObjectiveActions;
};

export type TutorialSpeaker = {
  name: string;
  // blueprint id: its card sprite is shown next to the text
  portrait?: string;
};

// where the box sits around its anchor, as floating-ui names it
export type TutorialAnchorPlacement =
  | 'top'
  | 'top-start'
  | 'top-end'
  | 'right'
  | 'right-start'
  | 'right-end'
  | 'bottom'
  | 'bottom-start'
  | 'bottom-end'
  | 'left'
  | 'left-start'
  | 'left-end';

export type TutorialTextBoxAnchor<T extends AnyObject = AnyObject> =
  // a point on the screen, the box sits above it. Values are px, or % of the viewport
  | { type: 'screen'; left?: string; right?: string; top?: string; bottom?: string }
  // a speech bubble pointing at a card on the board, that follows it when it moves.
  // The card is resolved again by id each time the box is drawn, so returning a card of a previous game (before a retry) is fine
  | {
      type: 'card';
      card: (ctx: TutorialContext<T>) => Nullable<AnyCard>;
      placement?: TutorialAnchorPlacement;
    }
  // a speech bubble pointing at any element of the page
  | {
      type: 'element';
      element: (ctx: TutorialContext<T>) => Nullable<HTMLElement>;
      placement?: TutorialAnchorPlacement;
    };

export type TutorialTextBox<T extends AnyObject = AnyObject> = {
  onEnter?: (ctx: TutorialContext<T>) => MaybePromise<void>;
  // a function for the numbers of the game being played. Rules stay general: they are read again later
  text: string | ((ctx: TutorialContext<T>) => string);
  anchor: TutorialTextBoxAnchor<T>;
} & (
  | { speaker: TutorialSpeaker; rule?: never }
  // a rule of the game, under this title. Nobody says it
  | { rule: string; speaker?: never }
) &
  (
    | {
        canManuallyAdvance: true; // wether or not the player can click "next" to show the next text box
        advanceCondition?: never;
      }
    | {
        canManuallyAdvance?: false;
        canAdvance?: false;
        advanceCondition: (ctx: TutorialContext<T>) => boolean; // Determines if the condition are met to advance to the next textbox
      }
  );

export type TutorialStepValidationResult =
  | {
      isValid: true;
    }
  | {
      isValid: false;
      reason: string;
    };

export type TutorialStepId = number;

export type TutorialStep<T extends AnyObject = AnyObject> = {
  id: TutorialStepId;
  meta: T;
  setup: (ctx: TutorialContext<T>) => MaybePromise<void>;
  teardown: (ctx: TutorialContext<T>) => MaybePromise<void>;
  textBoxes: TutorialTextBox<T>[];
  validateInput(
    input: SerializedInput,
    ctx: TutorialContext<T>
  ): TutorialStepValidationResult;
  getNextStep?: (ctx: TutorialContext<T>) => Nullable<TutorialStepId>;
  solveCondition: (ctx: TutorialContext<T>) => boolean; // Determines if the condition are met to go to the next step
  failedCondition: (ctx: TutorialContext<T>) => boolean; // Determines if the condition are met to fail the current step and ask to retry
  canRetry: (ctx: TutorialContext<T>) => boolean;
  /**
   * The step starts a new game: a mission made of exercises gives each one its own position.
   * These options replace the mission's, {} starts from the same ones.
   * The step before it has to end with its texts (endsWithTexts), so the game it drops isn't in the middle of an input.
   */
  newGame?: Partial<Pick<GameOptions, 'players' | 'rngSeed' | 'overrides'>>;
  /**
   * Trying again starts another game, with these options instead of the mission's, rather than the same one again:
   * a whole match gets other hands. Only for a step that starts with its game.
   */
  getRetryGame?: (
    retryCount: number
  ) => Partial<Pick<GameOptions, 'players' | 'rngSeed' | 'overrides'>>;
  // the step has nothing to solve: it ends once the player has read its last text box
  endsWithTexts?: boolean;
  // which rule made the player fail, shown with the button to try again
  getFailureReason?: (ctx: TutorialContext<T>) => string;
};

export type Tutorial<T extends AnyObject = AnyObject> = {
  currentStep: TutorialStep<T>;
  meta: T;
  initialize: (client: GameClient) => Promise<void>;
  start(): MaybePromise<GameStateSnapshot<SerializedOmniscientState>>;
  dispatch(input: SerializedInput): TutorialStepValidationResult;
  retry(): Promise<MaybePromise<GameStateSnapshot<SerializedOmniscientState>>>;
};

export type TutorialReplayCheckResult = {
  stepId: TutorialStepId;
  matches: boolean;
  // what differs between the live game and the game a retry would rebuild
  differences: string[];
};

export type TutorialOptions<T extends AnyObject = AnyObject> = {
  gameOptions: GameOptions;
  steps: TutorialStep<T>[]; // the first step is the root, default order is the array order
  meta: T;
  /**
   * Dev only. When a step starts, rebuilds the game from the step's history in a hidden copy, like a retry does,
   * and compares it with the live game. A mismatch means mission code changed the game without an input.
   * Without onResult, a mismatch is logged as an error.
   */
  replayCheck?: {
    onResult?: (result: TutorialReplayCheckResult) => void;
    // how long the hidden copy has to catch up with the live game
    timeoutMs?: number;
  };
};

const diffStates = (
  live: SerializedOmniscientState,
  replayed: SerializedOmniscientState
): string[] => {
  const differences: string[] = [];
  const keys = new Set([...Object.keys(live), ...Object.keys(replayed)]) as Set<
    keyof SerializedOmniscientState
  >;
  for (const key of keys) {
    if (key === 'entities') continue;
    if (JSON.stringify(live[key]) !== JSON.stringify(replayed[key])) {
      differences.push(`${key} differs`);
    }
  }
  const entityIds = new Set([
    ...Object.keys(live.entities),
    ...Object.keys(replayed.entities)
  ]);
  for (const id of entityIds) {
    const liveEntity = live.entities[id];
    const replayedEntity = replayed.entities[id];
    if (!replayedEntity) {
      differences.push(`${id} exists in the live game only`);
    } else if (!liveEntity) {
      differences.push(`${id} exists in the replay only`);
    } else if (JSON.stringify(liveEntity) !== JSON.stringify(replayedEntity)) {
      differences.push(`${id} differs`);
    }
  }
  return differences;
};

export class TutorialV2<T extends AnyObject = AnyObject> implements Tutorial<T> {
  // the ones of the current game: a step can start a new one
  private gameOptions: GameOptions;

  private game: Game;

  private readonly missionGameOptions: GameOptions;

  private readonly steps: TutorialStep<T>[];

  private client!: GameClient;

  private stepIndex = 0;

  private _status: TutorialStatus = 'not_started';

  private _retryCount = 0;

  readonly logger = new Logger();

  readonly meta: T;

  private historyForCurrentStep: SerializedInput[] = [];

  private readonly replayCheck: TutorialOptions['replayCheck'];

  private snapshotCallbacks: Array<
    (snapshot: GameStateSnapshot<PatchBasedSnapshotDiff>) => void
  > = [];
  private enterStepCallbacks: Array<(ctx: TutorialContext<T>) => MaybePromise<void>> = [];
  private validationCallbacks: Array<
    (result: TutorialStepValidationResult, ctx: TutorialContext<T>) => MaybePromise<void>
  > = [];
  private newGameCallbacks: Array<
    (snapshot: GameStateSnapshot<SerializedOmniscientState>) => MaybePromise<void>
  > = [];
  private objectiveCallbacks: Array<(objective: Nullable<string>) => void> = [];

  private _objective: Nullable<string> = null;

  // what a retry of the current step restores, before the step's setup runs again
  private objectiveForCurrentStep: Nullable<string> = null;

  constructor(options: TutorialOptions<T>) {
    if (!options.steps.length) {
      throw new Error('Tutorial needs at least one step');
    }
    this.missionGameOptions = options.gameOptions;
    this.gameOptions = this.allowScripts(options.gameOptions);
    // retrying the first step must replay the initial history, not start from an empty game
    this.historyForCurrentStep = options.gameOptions.history ?? [];
    this.game = this.createGame(this.gameOptions);
    this.steps = options.steps;
    this.meta = options.meta;
    this.replayCheck = options.replayCheck;
    this.logger.addLogger(consoleLogger);
    this.next = this.next.bind(this);
  }

  private allowScripts(options: GameOptions): GameOptions {
    return {
      ...options,
      overrides: {
        ...options.overrides,
        config: { ...options.overrides.config, ALLOW_SCRIPTED_INPUTS: true }
      }
    };
  }

  private createGame(options: GameOptions) {
    const game = new Game(options);
    game.logger.addLogger(consoleLogger);
    watchGoals(game);
    return game;
  }

  get ctx(): TutorialContext<T> {
    return {
      game: this.game,
      client: this.client,
      status: this._status,
      meta: this.meta,
      retryCount: this._retryCount,
      currentStep: this.currentStep,
      next: this.next,
      script: this.script,
      opponent: this.opponent,
      objective: this.objectiveController
    };
  }

  get objective() {
    return this._objective;
  }

  onObjectiveChange(callback: (objective: Nullable<string>) => void) {
    this.objectiveCallbacks.push(callback);
  }

  private setObjective(objective: Nullable<string>) {
    this._objective = objective;
    for (const callback of this.objectiveCallbacks) callback(objective);
  }

  private readonly objectiveController: TutorialObjectiveActions = {
    show: text => this.setObjective(text),
    update: text => this.setObjective(text),
    hide: () => this.setObjective(null)
  };

  private async dispatchInput(input: SerializedInput) {
    await this.game.dispatch(input);
  }

  private readonly script = (scriptId: TutorialScriptId, args: JSONObject = {}) =>
    this.dispatchInput({
      type: 'runScript',
      payload: { playerId: this.game.playerSystem.player1.id, scriptId, args }
    });

  private get opponentId() {
    return this.game.playerSystem.player2.id;
  }

  private readonly opponent: TutorialOpponentActions = {
    playCard: id =>
      this.dispatchInput({
        type: 'declarePlayCard',
        payload: { playerId: this.opponentId, id }
      }),
    selectSpace: id =>
      this.dispatchInput({
        type: 'selectSpaceOnBoard',
        payload: { playerId: this.opponentId, id }
      }),
    selectCard: cardId =>
      this.dispatchInput({
        type: 'selectCardOnBoard',
        payload: { playerId: this.opponentId, cardId }
      }),
    chooseCards: indices =>
      this.dispatchInput({
        type: 'chooseCards',
        payload: { playerId: this.opponentId, indices }
      }),
    move: (cardId, zone, index) =>
      this.dispatchInput({
        type: 'move',
        payload: { playerId: this.opponentId, cardId, zone, index }
      }),
    score: minionId =>
      this.dispatchInput({
        type: 'score',
        payload: { playerId: this.opponentId, minionId }
      }),
    attack: (attackerId, targetId) =>
      this.dispatchInput({
        type: 'declareAttack',
        payload: { playerId: this.opponentId, attackerId, targetId }
      }),
    pass: () =>
      this.dispatchInput({ type: 'pass', payload: { playerId: this.opponentId } })
  };

  get currentStep(): TutorialStep<T> {
    return this.steps[this.stepIndex];
  }

  get status() {
    return this._status;
  }

  get retryCount() {
    return this._retryCount;
  }

  inspect() {
    this.logger.log(this.ctx);
  }

  getFullState() {
    return {
      snapshot: this.game.snapshotSystem.getLatestOmniscientSnapshot(),
      history: this.game.inputSystem.serialize(),
      events: this.game.snapshotSystem.getOmniscientEventLog()
    };
  }

  onSnapshot(callback: (snapshot: GameStateSnapshot<PatchBasedSnapshotDiff>) => void) {
    this.snapshotCallbacks.push(callback);
  }

  onEnterStep(callback: (ctx: TutorialContext<T>) => MaybePromise<void>) {
    this.enterStepCallbacks.push(callback);
  }

  onValidation(
    callback: (
      result: TutorialStepValidationResult,
      ctx: TutorialContext<T>
    ) => MaybePromise<void>
  ) {
    this.validationCallbacks.push(callback);
  }

  /** A step started a new game: the client has to start again from this snapshot, like after a retry. */
  onNewGame(
    callback: (
      snapshot: GameStateSnapshot<SerializedOmniscientState>
    ) => MaybePromise<void>
  ) {
    this.newGameCallbacks.push(callback);
  }

  async next() {
    await this.leaveStep();
    this.stepIndex++;
    if (this.currentStep.newGame) return this.startNewGame(this.currentStep.newGame);
    this.historyForCurrentStep = this.game.inputSystem.serialize();
    this.objectiveForCurrentStep = this._objective;
    this._retryCount = 0;
    void this.enterStep();
  }

  private setNewGameOptions(options: NonNullable<TutorialStep<T>['newGame']>) {
    this.gameOptions = this.allowScripts({
      ...this.missionGameOptions,
      ...options,
      history: []
    });
    this.historyForCurrentStep = [];
  }

  private async startNewGame(options: NonNullable<TutorialStep<T>['newGame']>) {
    this.setNewGameOptions(options);
    this.objectiveForCurrentStep = null;
    this._retryCount = 0;
    const snapshot = await this.replaceGame();
    for (const callback of this.newGameCallbacks) await callback(snapshot);
  }

  async initialize(client: GameClient) {
    this.client = client;
    await this.game.initialize();
    this.forwardSnapshots();
    this.watchStepConditions();
  }

  private forwardSnapshots() {
    this.game.subscribeOmniscient(async snapshot => {
      for (const callback of this.snapshotCallbacks) {
        await callback(snapshot);
      }
    });
  }

  private watchStepConditions() {
    this.game.on(GAME_EVENTS.INPUT_END, async event => {
      // scripts only set the step up: the mission dispatches them, they are not the player's progress
      if (event.data.input.name === 'runScript') return;
      await this.game.inputSystem.schedule(async () => {
        const successful = this.currentStep.solveCondition(this.ctx);
        if (successful) {
          return this.next();
        }
        this.checkFailure();
      });
    });
    // the input that ends a turn only ends once both players have answered the next turn's replace:
    // a step failed by the end of the turn is reported as the choice starts, not after a choice for a turn the step won't play.
    // It runs on every card choice, mid-turn ones included: a step that has already failed is failed there too
    this.game.on(GAME_EVENTS.INTERACTION_AFTER_CHANGE_STATE, async event => {
      if (event.data.to.state !== INTERACTION_STATES.CHOOSING_CARDS) return;
      // a solved step moves on when the input ends, like after any input
      if (this.currentStep.solveCondition(this.ctx)) return;
      this.checkFailure();
    });
  }

  private checkFailure() {
    if (this._status === TUTORIAL_STATUSES.FAILED) return;
    if (this.currentStep.failedCondition?.(this.ctx)) {
      this._retryCount++;
      this._status = TUTORIAL_STATUSES.FAILED;
    }
  }

  private async enterStep() {
    if (this.replayCheck) {
      // the live state is read before the step's setup changes it
      void this.checkReplay(
        this.currentStep.id,
        [...this.historyForCurrentStep],
        this.game.snapshotSystem.serializeCurrentState()
      );
    }
    await this.currentStep.setup(this.ctx);
    for (const callback of this.enterStepCallbacks) {
      await callback(this.ctx);
    }
    await this.game.snapshotSystem.takeSnapshot();
  }

  private async checkReplay(
    stepId: TutorialStepId,
    history: SerializedInput[],
    liveState: SerializedOmniscientState
  ) {
    const { onResult, timeoutMs = 3000 } = this.replayCheck!;
    const replay = new Game({
      ...this.gameOptions,
      id: `${this.gameOptions.id}-replay-check`,
      history,
      enableSnapshots: false
    });
    let differences: string[] = [];
    try {
      await replay.initialize();
      // the replay dispatches its history without waiting for each input to resolve
      const deadline = performance.now() + timeoutMs;
      do {
        differences = diffStates(
          liveState,
          replay.snapshotSystem.serializeCurrentState()
        );
        if (!differences.length) break;
        await waitFor(50);
      } while (performance.now() < deadline);
    } finally {
      replay.shutdown();
    }

    const result = { stepId, matches: differences.length === 0, differences };
    if (onResult) {
      onResult(result);
    } else if (!result.matches) {
      this.logger.error(
        `[Tutorial] Step ${stepId}: a retry would not rebuild the same game. Some mission code changed the game without dispatching an input (use ctx.script or ctx.opponent).`,
        differences
      );
    }
  }

  private async leaveStep() {
    await this.currentStep.teardown(this.ctx);
  }

  async start() {
    assert(this._status === TUTORIAL_STATUSES.NOT_STARTED);
    this._status = TUTORIAL_STATUSES.IN_PROGRESS;

    await this.enterStep();
    return this.game.snapshotSystem.getLatestOmniscientSnapshot();
  }

  async retry() {
    assert(
      this._status === TUTORIAL_STATUSES.IN_PROGRESS ||
        this._status === TUTORIAL_STATUSES.FAILED
    );
    await this.leaveStep();
    const retryGame = this.currentStep.getRetryGame?.(this._retryCount);
    if (retryGame) this.setNewGameOptions(retryGame);
    return this.replaceGame();
  }

  /** Drops the game for a new one that replays the step's history, and enters the step. */
  private async replaceGame() {
    // removes every listener on the old game, including the ones set up by the step,
    // so it can't send snapshots to the client anymore
    this.game.shutdown();
    this.game = this.createGame({
      ...this.gameOptions,
      history: this.historyForCurrentStep
    });

    await this.game.initialize();
    this.watchStepConditions();

    this._status = TUTORIAL_STATUSES.IN_PROGRESS;
    if (this._objective !== this.objectiveForCurrentStep) {
      this.setObjective(this.objectiveForCurrentStep);
    }
    await this.enterStep();
    // only forward snapshots once the step is entered: the client still holds the old game's state
    // until it is initialized with the snapshot returned here
    this.forwardSnapshots();
    return this.game.snapshotSystem.getLatestOmniscientSnapshot();
  }

  dispatch(input: SerializedInput) {
    assert(this._status === TUTORIAL_STATUSES.IN_PROGRESS);

    const validationResult = this.currentStep.validateInput(input, this.ctx);
    for (const callback of this.validationCallbacks) {
      void callback(validationResult, this.ctx);
    }

    if (validationResult.isValid) {
      void this.game.dispatch(input);
    }

    return validationResult;
  }
}
