---
name: card-fx
description: Map Duelyst visual effects onto card blueprints (the `fx` property). Use after adding new spells or secrets, or when the user asks to give a card the visual effects of a Duelyst spell.
---

`map-fx.mjs` finds the Duelyst spell, resolves its sprites and animations and writes the `fx` block into the blueprint, with the helpers of `packages/engine/src/card/sprite-fx.ts`: `spriteFx` for spells, `secretSpriteFx` for secrets. Run it from the repo root; `--help` lists every form.

1. **List** the cards without fx:

   ```bash
   node .claude/skills/card-fx/map-fx.mjs
   ```

2. **Apply** the ones marked `matches X [Identifier]`. Among the nearest names, take one yourself only when it is the same card spelled differently ("Lasting Judgment" is "Lasting Judgement"):

   ```bash
   node .claude/skills/card-fx/map-fx.mjs true-strike "lasting-judgment=lasting judgement"
   ```

   Done when every line says `OK`. The other cards stay without `fx` unless the user names a Duelyst spell for them.

3. **Place** the sprites. By default a spell plays them on what the player chose, and a secret on itself. Compare that with what each card you applied affects in its `onPlay` or `onTrigger`, and where they differ, add `castAt` (one card or space, for `cast`) or `applyTo` (a list, for `applied`):

   - a spell that targets a battlefield: `castAt: chosenBattlefield`, its Location instead of the space that was picked;
   - an area or random effect: `applyTo` calls the function that `onPlay` gets its victims from. Extract one when there is none, so both always agree;
   - a secret: the minion, attacker or target of the `event`.

   Done when every applied card has its sprites on what it affects.

4. **Check** that the engine type-checks, and that every sprite and animation exists, from `packages/client`: `npx vitest run src/card/card-fx.spec.ts`.

5. **Report** the cards left without fx.

## Reference

- The effects are played right before `onPlay` or `onTrigger`, which waits for the `impact` step: 500 ms after the start, or `impactAt`.
- `--force` rewrites the whole block: add `castAt`, `applyTo` and `impactAt` back afterwards.
- An effect that needs more than sprites (light, shake, several beats) is a handwritten function that returns the `VFXSequence` itself, see `packages/engine/src/game/systems/vfx.system.ts`.
- A card without `fx` plays a puff of smoke.
- "has no fx in Duelyst" means that the card exists there, but its effect id leads nowhere.
- `duelyst-fx.json` holds every Duelyst spell, written by `extract-duelyst-fx.mjs` from a clone of open-duelyst. Change the extractor and run it again rather than editing the file.
- The `skipped` of a spell in that file names what Duelyst also shows and we have no equivalent for: lights, vortexes, particles and chains.
- `(unnamed)` spells of the set `fx` are effects whose card is gone from Duelyst.
