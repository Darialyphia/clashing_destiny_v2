import Anthropic from '@anthropic-ai/sdk';
import { waitFor } from '@game/shared';
import { z } from 'zod';
import type { Game } from '../../game/game';
import { GAME_PHASES } from '../../game/game.enums';
import { GAME_EVENTS } from '../../game/game.events';
import type { SerializedInput } from '../../input/input-system';
import { InputError } from '../../input/input-errors';
import { getDecision, getInputKey, type Decision } from './decision';
import type { MatchDeck } from './decks';
import { GameView } from './game-view';
import {
  emptyUsage,
  getCost,
  MODELS,
  type Budget,
  type Effort,
  type ModelName,
  type TokenUsage
} from './models';
import { buildDecisionPrompt, buildSystemPrompt } from './prompt';

// thinking counts towards it
const MAX_OUTPUT_TOKENS = 8000;
const REQUEST_TIMEOUT_MS = 120_000;
// the game can take several snapshots in a row for one input: only the last one matters
const SETTLE_DELAY_MS = 20;

const answerSchema = z.object({
  reason: z.string(),
  choices: z.array(z.number().int()),
  plan: z.string()
});

const ANSWER_JSON_SCHEMA = {
  type: 'object',
  properties: {
    reason: { type: 'string' },
    choices: { type: 'array', items: { type: 'integer' } },
    plan: { type: 'string' }
  },
  required: ['reason', 'choices', 'plan'],
  additionalProperties: false
};

export type DecisionRecord = {
  turn: number;
  playerId: string;
  question: string;
  options: string[];
  choices: string[];
  heuristicChoices: string[];
  agreesWithHeuristic: boolean;
  reason: string | null;
  plan: string | null;
  // why the heuristic AI's choice was played instead of the LLM's
  fallbackReason: string | null;
  durationMs: number;
  usage: TokenUsage;
  cost: number;
  prompt: string;
};

export type LlmPlayerOptions = {
  client: Anthropic;
  model: ModelName;
  effort: Effort;
  budget: Budget;
  deck: MatchDeck;
  opponentDeck: MatchDeck;
  onDecision: (record: DecisionRecord) => void;
  // an error that makes the rest of the game pointless, like a refused API key or the budget being reached
  onFatalError: (error: unknown) => void;
};

type Answer = {
  indices: number[];
  reason: string | null;
  plan: string | null;
  fallbackReason: string | null;
  usage: TokenUsage;
};

/**
 * Plays a side of a game by asking Claude to pick among the legal moves.
 * When an answer is unusable, it plays the move of the heuristic AI.
 */
export class LlmPlayer {
  readonly systemPrompt: string;

  private readonly view: GameView;

  private readonly unsubscribers: Array<() => void> = [];

  private plan = '';

  private snapshotCount = 0;

  private isDeciding = false;

  private isShutDown = false;

  // ids of the cards and abilities whose use was cancelled this turn, like the heuristic AI does to not loop
  private readonly cancelledPlays = new Set<string>();

  // inputs the engine rejected since the last accepted one
  private readonly rejectedInputs = new Set<string>();

  private lastInput: SerializedInput | null = null;

  constructor(
    private readonly game: Game,
    private readonly playerId: string,
    private readonly options: LlmPlayerOptions
  ) {
    this.view = new GameView(game, playerId);
    this.systemPrompt = buildSystemPrompt(options.deck, options.opponentDeck);
  }

  // whether it is waiting for an answer, in which case the game standing still is normal
  get isThinking() {
    return this.isDeciding;
  }

  initialize() {
    this.unsubscribers.push(
      this.game.on(GAME_EVENTS.TURN_START, () => {
        this.cancelledPlays.clear();
        this.plan = '';
      }),
      this.game.on(GAME_EVENTS.CANCEL_PLAY, ({ data: { card } }) => {
        if (card.player.id === this.playerId) this.cancelledPlays.add(card.id);
      }),
      this.game.on(GAME_EVENTS.ABILITY_CANCEL_USE, ({ data: { card, abilityId } }) => {
        if (card.player.id !== this.playerId) return;
        const ability = card.abilityManager.getAbility(abilityId);
        if (ability) this.cancelledPlays.add(ability.id);
      }),
      this.game.on(GAME_EVENTS.INPUT_END, () => {
        this.rejectedInputs.clear();
      }),
      this.game.on(GAME_EVENTS.ERROR, ({ data: { error } }) => {
        if (error instanceof InputError && this.lastInput) {
          this.rejectedInputs.add(getInputKey(this.lastInput));
        }
      }),
      // not awaited: the game awaits its listeners, so it would freeze
      this.game.on(GAME_EVENTS.NEW_SNAPSHOT, () => {
        void this.onSnapshot();
      })
    );
  }

  shutdown() {
    this.isShutDown = true;
    this.unsubscribers.forEach(unsubscribe => unsubscribe());
    this.view.shutdown();
  }

  private get canAct() {
    return (
      !this.isShutDown &&
      this.game.gamePhaseSystem.getState() !== GAME_PHASES.GAME_END &&
      this.game.activePlayers.some(player => player.id === this.playerId)
    );
  }

  private async onSnapshot() {
    const snapshot = ++this.snapshotCount;
    await waitFor(SETTLE_DELAY_MS);
    // while a decision is being made, only the opponent's mulligan can produce a snapshot
    if (snapshot !== this.snapshotCount || this.isDeciding || !this.canAct) return;

    this.isDeciding = true;
    let input: SerializedInput | null = null;
    try {
      input = await this.decide();
    } catch (error) {
      if (!this.isShutDown) this.options.onFatalError(error);
    } finally {
      this.isDeciding = false;
    }
    if (!input || !this.canAct) return;
    this.lastInput = input;
    // not awaited: an input that asks for a selection only resolves after the next decisions
    void this.game.dispatch(input);
  }

  private async decide(): Promise<SerializedInput | null> {
    const decision = getDecision(
      this.game,
      this.playerId,
      this.view,
      this.cancelledPlays,
      this.rejectedInputs
    );
    if (!decision) return null;
    // nothing to decide
    if (decision.min === decision.max && decision.options.length === decision.max) {
      return decision.toInput(decision.options.map((_, index) => index));
    }

    const turn = this.game.turnSystem.elapsedTurns + 1;
    const prompt = buildDecisionPrompt(this.view, decision, this.plan);
    const startedAt = Date.now();
    const answer = await this.ask(prompt, decision);
    if (answer.plan !== null) this.plan = answer.plan;

    const getLabels = (indices: number[]) =>
      indices.map(index => decision.options[index]);
    const choices = getLabels(answer.indices);
    const heuristicChoices = getLabels(decision.heuristicPick);
    this.options.onDecision({
      turn,
      playerId: this.playerId,
      question: decision.question,
      options: decision.options,
      choices,
      heuristicChoices,
      agreesWithHeuristic:
        JSON.stringify([...choices].sort()) ===
        JSON.stringify([...heuristicChoices].sort()),
      reason: answer.reason,
      plan: answer.plan,
      fallbackReason: answer.fallbackReason,
      durationMs: Date.now() - startedAt,
      usage: answer.usage,
      cost: getCost(this.options.model, answer.usage),
      prompt
    });
    return decision.toInput(answer.indices);
  }

  private async ask(prompt: string, decision: Decision): Promise<Answer> {
    const { client, model, effort, budget } = this.options;
    const fallback = (fallbackReason: string, usage = emptyUsage()): Answer => ({
      indices: decision.heuristicPick,
      reason: null,
      plan: null,
      fallbackReason,
      usage
    });

    budget.assertCanAfford(
      model,
      this.systemPrompt.length + prompt.length,
      MAX_OUTPUT_TOKENS
    );

    let response: Anthropic.Message;
    try {
      response = await client.messages.create(
        {
          model: MODELS[model].id,
          max_tokens: MAX_OUTPUT_TOKENS,
          thinking: { type: 'adaptive' },
          output_config: {
            effort,
            format: { type: 'json_schema', schema: ANSWER_JSON_SCHEMA }
          },
          // the same for the whole game, so it is cached. The prompt after it changes every time
          system: [
            {
              type: 'text',
              text: this.systemPrompt,
              cache_control: { type: 'ephemeral' }
            }
          ],
          messages: [{ role: 'user', content: prompt }]
        },
        { timeout: REQUEST_TIMEOUT_MS }
      );
    } catch (error) {
      // the SDK has already retried these
      const isTemporary =
        error instanceof Anthropic.APIConnectionError ||
        error instanceof Anthropic.RateLimitError ||
        error instanceof Anthropic.InternalServerError;
      if (isTemporary) return fallback(`API error: ${(error as Error).message}`);
      throw error;
    }

    const usage: TokenUsage = {
      input: response.usage.input_tokens,
      cacheWrite: response.usage.cache_creation_input_tokens ?? 0,
      cacheRead: response.usage.cache_read_input_tokens ?? 0,
      output: response.usage.output_tokens
    };
    budget.add(getCost(model, usage));

    if (response.stop_reason !== 'end_turn') {
      return fallback(`stopped early: ${response.stop_reason}`, usage);
    }
    const text = response.content.find(block => block.type === 'text')?.text ?? '';
    let answer: z.infer<typeof answerSchema>;
    try {
      answer = answerSchema.parse(JSON.parse(text));
    } catch {
      return fallback('unreadable answer', usage);
    }

    const indices = [...new Set(answer.choices)].map(choice => choice - 1);
    const isValid =
      indices.length >= decision.min &&
      indices.length <= decision.max &&
      indices.every(index => index >= 0 && index < decision.options.length);
    if (!isValid) {
      return fallback(`invalid choices: ${JSON.stringify(answer.choices)}`, usage);
    }
    return {
      indices,
      reason: answer.reason,
      plan: answer.plan,
      fallbackReason: null,
      usage
    };
  }
}
