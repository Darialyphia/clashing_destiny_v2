---
name: card-creation
description: Design, implement or rework a card (minion, spell, artifact, secret, Location). Use when the user asks for card ideas, describes a card to add, or changes what an existing card does.
---

Cards are blueprints in `packages/engine/src/card/sets/core/<kind>/<card-id>.ts`. Commands below run from `packages/engine`.

1. **Settle the design.** When the user gave the effect, implement that effect. When they asked for ideas, pitch 2 or 3 per card following [Design](#design), and wait for their pick. Done when you can write the exact card text, cost and stats.

2. **Find the siblings.** Grep `src/card/sets/core` for the 1 or 2 cards whose effect is closest, by the keyword, modifier or trigger they use, and start from them. An effect that fits an existing modifier (`src/modifier/modifiers`), mixin (`src/modifier/mixins`), targeting rule (`src/card/card-utils.ts`) or helper (`src/card/*-utils.ts`) uses it.

3. **Write the blueprint**: numbers in a `CONFIG` that both the text and the code read, text following [Card text](#card-text), hints following [AI hints](#ai-hints). When no sprite exists for it in `packages/client/src/assets/cards/<kind>`, point `art` at `<kind>/<card-id>` and tell the user it is missing.

4. **Register it**: `npx tsx src/scripts/dev-card-sets.ts --once` regenerates `core.set.ts` and `src/generated/cards.ts`. It registers every `export const` in the card folders, so shared code goes in `src/card/*-utils.ts`.

5. **Test the effect** in the spec that already covers its faction and kind in `__test__/cards` (`faction-artifacts-secrets.spec.ts` for artifacts and secrets), under a `describe` with the card's name: one test per thing the card says it does, plus the limit most likely to break (wrong target, end of turn, card leaving the board).

6. **Verify, with the bare minimum**: the card does what it says it does. Done when these two pass, with your tests counted as passed rather than skipped:

   ```bash
   npx tsc --noEmit
   npx vitest run __test__/cards/<spec> --silent -t "<card name>"
   ```

   When you changed code shared with other cards, run the specs of those cards too. Balance is judged by the user in playtests, and full suites, AI games and the browser are for when they ask.

7. **Record rulings.** When the text leaves a question a player would ask (who chooses, what happens to an exhausted minion, whether a trigger counts), add the answer to the Cards section of `docs/rulings.md`.

8. **Report** the final text, cost and stats, and any choice you made that the user didn't specify. New cards without sounds go through the `card-sounds` skill, and missing minion art through `card-sprites` if the user wants it.

## Design

Most cards borrow the name, art and theme of a Duelyst card. The effect is **original**: Duelyst is played on a grid with a general, so ask what that character would do in _this_ game, and use what this game has that Duelyst doesn't:

- **Initiative** alternates after every action, so an action is a cost of its own, and Instant, passing, and acting first or last are worth something.
- **Exhaust**: attacking and scoring compete for the same minion. A ready minion is a threat, an exhausted one a target.
- **Two battlefields and a base**: where a minion is, moves to or retreats from, who is in front of it, who is alone, and the influence that wins each battlefield.
- **Supply**: mana comes from the cards in hand, so holding, drawing and reserving cards is ramp.
- **The Reserve, the discard pile, artifact durability, secrets set at a battlefield, Locations.**

A good pitch gives the player a decision, does one thing, and fits its faction: read the texts of the faction's other cards first, to build on what they do and avoid a card that already exists.

Rules questions are answered by `docs/rulings.md` and the code. `docs/RULEBOOK.md` is out of date.

**Numbers** are commandment/attack/HP. Current minions average about 1/2/2 at 2 mana, 2/2/4 at 4, 2/3/5 at 6 and 2/5/6 at 8, text included. Supply is 2 by default, 1 as a tax on a strong card, 3 on a deliberately weak one. `level` and `exp` follow the siblings of the same cost and rarity.

## Card text

- A minion speaks in the first person: "I", "me", "my allies here". "Allies" excludes the card itself, so write "me and my allies here" to include it. "Here" is the same battlefield.
- An effect given to another card is quoted, in that card's voice: give an ally minion "When I attack, ...".
- Commandment is **influence** in the text, and destinies are **Locations**.
- `formatStatsBuff` writes stat changes (`+0/+1/+0`).
- Tags: `<rt-keyword>` for keywords, `<rt-trigger>` for On Something, `<rt-timing>` for "End of turn" or "Once per turn", `<rt-card>` for another card's name, `<rt-mana>` for a mana amount, `<rt-location locations="battlefield"></rt-location>` before an effect only active there. A keyword's meaning lives in `src/card/card-keywords.ts`: its name is enough on the card.
- Abilities have their own `description`, shown under the main one, with the cost and exhaust icons added for you.

## Traps

- A card's `id` is permanent: collections and decks refer to it.
- `modifierType` identifies a modifier: give a temporary or granted one its own, or it merges with, or removes, the minion's permanent one.
- A temporary modifier on another card needs both `UntilEndOfTurnModifierMixin` and `RemoveOnLeaveBoardModifierMixin`. A modifier disabled by a toggle stops listening for the end of the turn: put the duration on a parent that is never toggled, as `boostAbility` does in `artifact-boost-utils.ts`.
- `card-utils.ts` has near-identical targeting rules. Check that the ally, enemy or any-minion one matches the text, in `canPlay`, `getTargets` and the AI targeting alike.
- `battlefield.spaces` is one player's side, `allSpaces` is both.
- Tutorial cards in `sets/tutorial` are separate copies that missions are tuned on. Leave them as they are unless the user includes them.

## AI hints

The types require them. Aim for an AI that plays the card at a sensible moment: take the closest persona, fill it with the `evaluate*` functions of `src/ai/evaluation.ts`, and leave a one-line comment on what isn't evaluated. Scores are in `AI_SCORE` units (`src/ai/ai-score.ts`).

| Card                                        | Hints                                                                                                                              |
| ------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| Minion without an effect the AI should know | `defaultAIMinion`                                                                                                                  |
| Minion with one                             | `mergeMinionTraits(defaultAIMinion, ...)` with the traits of `minion-traits.ts` (On Enter, On Move, On Kill, Channel, Zeal, auras) |
| Spell with one target                       | `targetedSpellPersona(targeting)`                                                                                                  |
| Any other spell                             | `spellPersona(evaluate)`                                                                                                           |
| Secret                                      | `secretPersona(evaluateTrigger)`                                                                                                   |
| Artifact boosting a minion this turn        | `boostAbility` with `boostArtifactPersona(boost)`                                                                                  |
| Artifact with another ability               | `abilityArtifactPersona(targeting)`, and `targetedAbilityHints(targeting)` on the ability                                          |
| Artifact with a passive effect              | `artifactPersona(evaluate)`                                                                                                        |

A target selection gets the same `targeting` through `pickTarget(targeting)`, so the AI picks the target it valued.
