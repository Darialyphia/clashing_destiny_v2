// USD per million tokens
type Pricing = { input: number; cacheWrite: number; cacheRead: number; output: number };

export const MODELS = {
  haiku: {
    id: 'claude-haiku-5-5',
    pricing: { input: 0.1, cacheWrite: 0.125, cacheRead: 0.01, output: 0.5 }
  },
  sonnet: {
    id: 'claude-sonnet-5-5',
    pricing: { input: 2, cacheWrite: 2.5, cacheRead: 0.1, output: 10 }
  },
  opus: {
    id: 'claude-opus-5-5',
    pricing: { input: 4, cacheWrite: 5, cacheRead: 0.2, output: 20 }
  }
} as const satisfies Record<string, { id: string; pricing: Pricing }>;

export type ModelName = keyof typeof MODELS;

export const isModelName = (name: string): name is ModelName =>
  Object.hasOwn(MODELS, name);

export const EFFORTS = ['low', 'medium', 'high'] as const;
export type Effort = (typeof EFFORTS)[number];

export type TokenUsage = {
  input: number;
  cacheWrite: number;
  cacheRead: number;
  output: number;
};

export const emptyUsage = (): TokenUsage => ({
  input: 0,
  cacheWrite: 0,
  cacheRead: 0,
  output: 0
});

export const getCost = (model: ModelName, usage: TokenUsage) => {
  const { pricing } = MODELS[model];
  return (
    (usage.input * pricing.input +
      usage.cacheWrite * pricing.cacheWrite +
      usage.cacheRead * pricing.cacheRead +
      usage.output * pricing.output) /
    1_000_000
  );
};

export class BudgetExceededError extends Error {
  constructor(limit: number) {
    super(`The next API call could exceed the $${limit} budget`);
  }
}

/**
 * The spending cap, shared by every game of a run.
 * A call is refused when its worst case could go over the cap.
 */
export class Budget {
  private _spent = 0;

  constructor(readonly limit: number) {}

  get spent() {
    return this._spent;
  }

  assertCanAfford(model: ModelName, promptLength: number, maxOutputTokens: number) {
    const worstCase = getCost(model, {
      ...emptyUsage(),
      // a token is rarely under 2 characters, so this overestimates
      cacheWrite: promptLength / 2,
      output: maxOutputTokens
    });
    if (this._spent + worstCase > this.limit) throw new BudgetExceededError(this.limit);
  }

  add(cost: number) {
    this._spent += cost;
  }
}
