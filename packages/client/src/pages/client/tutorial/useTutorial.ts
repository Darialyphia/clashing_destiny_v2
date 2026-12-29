import type { InjectionKey, Ref } from 'vue';
import type {
  GameClient,
  NetworkAdapter
} from '@game/engine/src/client/client';
import { type GameOptions } from '@game/engine/src/game/game';
import {
  TutorialV2,
  TUTORIAL_STATUSES,
  type TutorialContext,
  type TutorialOptions,
  type TutorialStep,
  type TutorialTextBox
} from '@game/engine/src/tutorial/v2/tutorial';
import { GAME_PHASES } from '@game/engine/src/game/game.enums';
import { useFxAdapter } from '@/game/composables/useFxAdapter';
import { provideGameCover } from '@/game/composables/useGameCover';
import {
  provideGameClient,
  useGameState,
  useMyPlayer
} from '@/game/composables/useGameClient';
import type { Nullable, Override } from '@game/shared';
import { useSafeInject } from '@/shared/composables/useSafeInject';

type FindElement = (ctx: TutorialContext) => Nullable<HTMLElement>;
/** An arrow over the board. An end can be off the side of the other one: something comes in, or leaves. */
export type TutorialPath = {
  from: FindElement | 'left' | 'right';
  to: FindElement | 'left' | 'right';
  label?: string;
  // what can't be done: crossed out
  isForbidden?: boolean;
};

type ClientTutorialTextBox = TutorialTextBox & {
  gesture?: {
    from: (ctx: TutorialContext) => Nullable<HTMLElement>;
    to: (ctx: TutorialContext) => Nullable<HTMLElement>;
  };
  hideDuringOpponentInitiative?: boolean;
  // adds up the Supply of the cards in hand, over them
  showsManaCount?: boolean;
  // arrows that show how things go from one place of the board to another
  paths?: TutorialPath[];
};
/**
 * Said once, the first time that it is relevant, after the text boxes of its step: a match has no fixed order.
 * It leaves as soon as it isn't relevant anymore, or once it has been read.
 */
export type TutorialReminder = Pick<
  TutorialTextBox,
  'anchor' | 'speaker' | 'rule'
> & {
  text: string;
  isRelevant: (ctx: TutorialContext) => boolean;
};

/** as it's shown, with the numbers of the game */
type ShownTextBox = ClientTutorialTextBox & { text: string };

export type TutorialRule = { title: string; text: string };

export type UseTutorialOptions = Override<
  TutorialOptions,
  {
    gameOptions: Pick<
      GameOptions,
      'players' | 'rngSeed' | 'history' | 'overrides'
    >;
    steps: Array<
      Override<
        TutorialStep,
        {
          textBoxes: Array<ClientTutorialTextBox>;
          reminders?: TutorialReminder[];
        }
      >
    >;
    boardType: 'single' | 'double';
    // the ones that the previous missions have explained, for the list of the rules
    knownRules?: TutorialRule[];
  }
>;

export type UseTutorialContext = {
  client: Ref<GameClient>;
  tutorial: Ref<TutorialV2>;
  currentStep: Ref<TutorialStep | null>;
  currentStepTextBox: Ref<Nullable<ShownTextBox>>;
  currentStepError: Ref<string | null>;
  // how many times the player did something that the step doesn't allow
  refusals: Ref<number>;
  // the free play objective line, null when hidden
  objective: Ref<Nullable<string>>;
  // the rules explained since the mission started, to be read again
  rules: Ref<TutorialRule[]>;
  // which rule made the player fail the current step
  failureReason: Ref<string | undefined>;
  next: () => Promise<void>;
  status: Ref<string | null>;
  isCurrentStepFailed: Ref<boolean>;
  isGameOver: Ref<boolean>;
  // changes every time the game is recreated by a retry, components holding game state can use it as a key
  gameKey: Ref<number>;
  start: () => Promise<void>;
  retry: () => Promise<void>;
};

export const TUTORIAL_INJECTION_KEY = Symbol(
  'TutorialContext'
) as InjectionKey<UseTutorialContext>;

export const provideTutorial = (options: UseTutorialOptions) => {
  // shallow: a deep ref would hand the game to the client's inputs as a reactive proxy, while the mission's
  // scripted inputs (ctx.script, ctx.opponent) use the raw game. Mixing both breaks identity checks in the engine,
  // like a minion finding no space to be played on. triggerRef on each client update refreshes what reads it
  const tutorial = shallowRef() as Ref<TutorialV2>;

  const networkAdapter: NetworkAdapter = {
    dispatch: input => {
      return tutorial.value.dispatch(input);
    },
    subscribe(cb) {
      return tutorial.value.onSnapshot(cb);
    },
    resync() {
      return Promise.resolve(tutorial.value.getFullState());
    }
  };

  const fxAdapter = useFxAdapter();

  const { client } = provideGameClient({
    networkAdapter,
    fxAdapter,
    gameType: 'online',
    playerId: 'p1',
    isSpectator: false
  });

  const currentStep = ref<TutorialStep | null>(null);
  const currentStepTextboxIndex = ref(0);
  const reminder = shallowRef<TutorialReminder | null>(null);
  const currentStepTextBox = computed(() => {
    const box = currentStep.value?.textBoxes[currentStepTextboxIndex.value] as
      | ClientTutorialTextBox
      | undefined;
    if (!box) {
      if (!reminder.value) return null;
      return { ...reminder.value, canManuallyAdvance: true } as ShownTextBox;
    }
    if (typeof box.text === 'string') return box as ShownTextBox;
    return { ...box, text: box.text(tutorial.value.ctx) } as ShownTextBox;
  });
  const currentStepError = ref<string | null>(null);
  const refusals = ref(0);
  const rules = ref<TutorialRule[]>([...(options.knownRules ?? [])]);
  watch(currentStepTextBox, box => {
    if (!box?.rule || rules.value.some(({ title }) => title === box.rule)) {
      return;
    }
    rules.value.push({ title: box.rule, text: box.text });
  });
  const gameKey = ref(0);
  let isDisposed = false;

  tutorial.value = new TutorialV2({
    gameOptions: {
      ...options.gameOptions,
      id: 'tutorial'
    },
    steps: options.steps,
    meta: {},
    // warns when mission code changed the game without an input, which breaks retries
    replayCheck: import.meta.env.DEV ? {} : undefined
  });

  // not said again after a retry
  const saidReminders = new Set<TutorialReminder>();
  const updateReminder = () => {
    const { ctx, status, currentStep: step } = tutorial.value;
    const isPlaying =
      status === TUTORIAL_STATUSES.IN_PROGRESS &&
      ctx.game.gamePhaseSystem.getState() !== GAME_PHASES.GAME_END;
    if (reminder.value && (!isPlaying || !reminder.value.isRelevant(ctx))) {
      reminder.value = null;
    }
    const areTextsRead = currentStepTextboxIndex.value >= step.textBoxes.length;
    if (reminder.value || !isPlaying || !areTextsRead) return;
    const { reminders = [] } = step as UseTutorialOptions['steps'][number];
    const next = reminders.find(
      candidate => !saidReminders.has(candidate) && candidate.isRelevant(ctx)
    );
    if (!next) return;
    saidReminders.add(next);
    reminder.value = next;
  };

  // On a retry the player has already read the step's explanations: skip to its first box that asks for an action.
  // The skipped boxes' onEnter still runs, in order, since it can set up the board or script the opponent.
  const getFirstTextBoxIndex = (step: TutorialStep, isRetry: boolean) => {
    if (!isRetry) return 0;
    const firstActionIndex = step.textBoxes.findIndex(
      box => !box.canManuallyAdvance
    );
    // nothing but explanations: they have all been read
    return firstActionIndex === -1 ? step.textBoxes.length : firstActionIndex;
  };

  tutorial.value.onEnterStep(async ctx => {
    currentStep.value = ctx.currentStep;
    const firstIndex = getFirstTextBoxIndex(
      ctx.currentStep,
      ctx.retryCount > 0
    );
    // no box is displayed while the skipped ones run
    currentStepTextboxIndex.value = -1;
    for (const box of ctx.currentStep.textBoxes.slice(0, firstIndex)) {
      await box.onEnter?.(tutorial.value.ctx);
    }
    currentStepTextboxIndex.value = firstIndex;
    await currentStepTextBox.value?.onEnter?.(tutorial.value.ctx);
    updateReminder();
  });
  const objective = ref<Nullable<string>>(tutorial.value.objective);
  tutorial.value.onObjectiveChange(value => {
    objective.value = value;
  });
  tutorial.value.onValidation(result => {
    if (!result.isValid) {
      // the choice modal waits for the game once a choice is sent, let the player choose again
      client.value.optimisticStateManager.clearChooseCardSelection();
      refusals.value++;
      currentStepError.value = result.reason || 'Invalid input';
      setTimeout(() => {
        currentStepError.value = null;
      }, 3000);
      return;
    }
    // the player acted: the highlight has served its purpose. Left to the next text box to clear,
    // it would dim the board during the animations, the opponent's turn, or a whole free play
    client.value.ui.highlightedElement = null;
  });
  // @ts-expect-error
  window.__debugGame = () => {
    console.log(tutorial.value.ctx.game);
  };
  // @ts-expect-error
  window.__debugClient = () => {
    tutorial.value.inspect();
  };
  // @ts-expect-error
  window.__debug = {
    tutorial: () => tutorial.value,
    client: () => client.value,
    currentStep: () => currentStep.value
  };

  const stopClientUpdate = client.value.onUpdate(() => {
    updateReminder();
    triggerRef(tutorial);
  });

  tutorial.value.onNewGame(async snapshot => {
    if (isDisposed) return;
    await client.value.initialize(
      snapshot,
      [],
      tutorial.value.getFullState().events
    );
    gameKey.value++;
    triggerRef(tutorial);
  });

  const advanceTextBox = async () => {
    if (isDisposed) return;
    if (reminder.value) {
      reminder.value = null;
      updateReminder();
      return;
    }
    const { endsWithTexts, textBoxes } = tutorial.value.currentStep;
    const isLast = currentStepTextboxIndex.value >= textBoxes.length - 1;
    if (endsWithTexts && isLast) {
      // hidden at once: a second click must not skip the next step
      currentStepTextboxIndex.value = -1;
      client.value.ui.highlightedElement = null;
      return tutorial.value.next();
    }
    currentStepTextboxIndex.value++;
    await currentStepTextBox.value?.onEnter?.(tutorial.value.ctx);
    updateReminder();
  };

  onUnmounted(() => {
    isDisposed = true;
    stopClientUpdate?.();
  });

  const ctx: UseTutorialContext = {
    client,
    tutorial,
    currentStep,
    currentStepTextBox,
    currentStepError,
    refusals,
    objective,
    rules,
    failureReason: computed(() => {
      const { ctx, status } = tutorial.value;
      if (status !== TUTORIAL_STATUSES.FAILED) return;
      return ctx.currentStep.getFailureReason?.(ctx);
    }),
    next: advanceTextBox,
    start: async () => {
      await tutorial.value.initialize(client.value);
      const snapshot = await tutorial.value.start();
      await client.value.initialize(
        snapshot,
        [],
        tutorial.value.getFullState().events
      );
    },
    retry: async () => {
      currentStepError.value = null;
      const snapshot = await tutorial.value.retry();
      await client.value.initialize(
        snapshot,
        [],
        tutorial.value.getFullState().events
      );
      gameKey.value++;
      // the status is read through the tutorial ref, which only client updates trigger:
      // a retried step where the player acts first sends none until they act, so the failed overlay would stay
      triggerRef(tutorial);
    },
    gameKey,
    isGameOver: computed(
      () =>
        tutorial.value.ctx.game.gamePhaseSystem.getState() ===
        GAME_PHASES.GAME_END
    ),
    status: computed(() => tutorial.value.status),
    // the engine checks the step's failedCondition after each input and flags the tutorial as failed
    isCurrentStepFailed: computed(
      () => tutorial.value.status === TUTORIAL_STATUSES.FAILED
    )
  };

  provide(TUTORIAL_INJECTION_KEY, ctx);
  // a choice the game still waits for, like the next turn's replace, would block the retry button
  provideGameCover(ctx.isCurrentStepFailed);

  return ctx;
};

export const useTutorial = () => useSafeInject(TUTORIAL_INJECTION_KEY);

/**
 * Whether the current text box, and its gesture, should be hidden right now.
 */
export const useIsCurrentTextBoxHidden = () => {
  const { currentStepTextBox, tutorial } = useTutorial();
  const state = useGameState();
  const myPlayer = useMyPlayer();

  return computed(() => {
    if (!currentStepTextBox.value) return true;
    if (!currentStepTextBox.value.hideDuringOpponentInitiative) return false;
    // the client state lags behind the game while it plays animations, so check both:
    // the box stays hidden from the moment the opponent gets the initiative until its actions are done animating
    const engineInitiativePlayer =
      tutorial.value.ctx.game.turnSystem.initiativePlayer.id;
    return (
      state.value.turn.initiativePlayer !== myPlayer.value.id ||
      engineInitiativePlayer !== myPlayer.value.id
    );
  });
};
