import type { JSONObject, MaybePromise } from '@game/shared';
import type { z } from 'zod';
import type { Game, GameOptions } from '../game';
import { InvalidScriptArgsError } from '../../input/input-errors';

/**
 * A scripted change to the game, run by the `runScript` input.
 * Its arguments are plain JSON so the input can be recorded in the history and replayed.
 * It must only depend on the game state and its arguments, so a replay gives the same result.
 */
export type GameScript = (game: Game, args: JSONObject) => MaybePromise<void>;

export type GameScriptRegistry = Record<string, GameScript>;

export const defineScript =
  <TSchema extends z.ZodTypeAny>(
    schema: TSchema,
    run: (game: Game, args: z.infer<TSchema>) => MaybePromise<void>
  ): GameScript =>
  (game, args) => {
    const parsed = schema.safeParse(args);
    if (!parsed.success) throw new InvalidScriptArgsError(parsed.error.message);
    return run(game, parsed.data);
  };

/**
 * Game options with scripting turned off and no custom scripts.
 * The server builds every matchmade game from these, so a client can never run scripts there.
 */
export const withoutScriptedInputs = (options: GameOptions): GameOptions => {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { scripts, ...rest } = options;
  return {
    ...rest,
    overrides: {
      ...options.overrides,
      config: { ...options.overrides?.config, ALLOW_SCRIPTED_INPUTS: false }
    }
  };
};
