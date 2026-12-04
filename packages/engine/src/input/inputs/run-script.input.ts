import { assert, type JSONValue } from '@game/shared';
import { z } from 'zod';
import { GAME_PHASES } from '../../game/game.enums';
import { defaultInputSchema, Input } from '../input';
import { ScriptedInputsDisabledError, UnknownScriptError } from '../input-errors';

const schema = defaultInputSchema.extend({
  scriptId: z.string(),
  args: z.record(z.string(), z.custom<JSONValue>()).default({})
});

/**
 * Runs a registered script (built-in or from the game options).
 * Only allowed when the ALLOW_SCRIPTED_INPUTS config flag is on: tutorials, puzzles and the sandbox.
 */
export class RunScriptInput extends Input<typeof schema> {
  readonly name = 'runScript';

  readonly allowedPhases = [
    GAME_PHASES.DRAW,
    GAME_PHASES.MAIN,
    GAME_PHASES.PLAY_CARD,
    GAME_PHASES.END
  ];

  protected payloadSchema = schema;

  async impl() {
    assert(this.game.config.ALLOW_SCRIPTED_INPUTS, new ScriptedInputsDisabledError());
    const script = this.game.getScript(this.payload.scriptId);
    assert(script, new UnknownScriptError(this.payload.scriptId));

    await script(this.game, this.payload.args);
  }
}
