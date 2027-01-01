# Game screen port plan

The new game screen was designed as a prototype with made-up data, then brought to the real game as `GameSceneV2` with this plan. Agreed on 2026-12-27. The prototype was deleted once everything was ported.

The current `GameScene` stays available in the old UI.

---

## 1. Decisions

- **Switching versions:** the new UI always shows the new screen, the old UI (`/client/*`) keeps the current one. Missions and replays, which both share, follow the UI that the device showed last (`isOnNewUi`).
- **Fights:** both blows land at the same time, like in the prototype. The engine sends them one after the other, so its client code needs a small addition to look ahead in the events of a snapshot. No rule changes.
- **Old `/client/*` pages:** they stay on the current game screen.
- **Board skins:** players buy them in the shop and choose one per deck, each player's side shows the one of their deck. Without one, the player's side is the courtyard and the opponent's side is the dojo.
- **Flairs:** not in the port.
- **Card foils:** drawn by the components that already exist (`SmallCard`, `cardV3` and `FoilCrystal`), nothing new to build.

## 2. Steps

The times are Claude's working time, without feedback rounds.

| Step             | What                                                                                                                                                                                                                        | Time   |
| ---------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ |
| 1. Foundations   | Move the prototype's components and composables to a shared folder. An adapter turns the real client state into the data they draw. `GameSceneV2` has the same props, slots and DOM ids as `GameScene`, behind the setting. | 15 min |
| 2. Playable      | Dragging cards, unit orders, targets, abilities, choice windows, the replace step of each turn, pass, cancel and menu, in AI and sandbox games.                                                                             | 25 min |
| 3. Effects       | Fights, landings, spells, secrets, scoring, stars, mana, draws and the turn banner, driven by the FX events.                                                                                                                | 25 min |
| 4. Missing parts | See section 4.                                                                                                                                                                                                              | 20 min |
| **Review**       | AI and sandbox games, on desktop and on a real phone.                                                                                                                                                                       |        |
| 5. Other modes   | PvP with its clocks and end of game, then spectator (revealed hands), then replays (switching sides, rewinding).                                                                                                            | 30 min |
| 6. Tutorial      | One-battlefield layout, hidden parts of the screen, highlights, reading cards by touch.                                                                                                                                     | 35 min |
| 7. Default       | The new UI always uses the new screen, there is no setting any more. The current `GameScene` goes away with the old UI.                                                                                                     |        |

All the steps are done, except removing the current `GameScene`. PvP was tried with the server's `Room` run locally, not yet from a real lobby to the results saved by the server. Replays were tried with a full game. Spectating a live game has not been tried: it's the same scene as a replay, without its controls.

Checks: full AI games on desktop and at 844×390, lint and type check on the files that changed.

## 3. How it works

### Data

- `game/composables/useGameClient.ts` and the engine's client are reused as they are.
- The prototype's `Battle` types are named after the view models, so the adapter is a computed `Battle` made from the client state.
- Cards are drawn from the view models, not from the blueprints: modified costs and stats, `isFoil`, `art.foil` and `cardSkinId` come from there.

### Playing a card

- `declarePlayCard` is sent when the drag starts. The engine takes the card out of the hand and answers with what can be targeted.
- Online, the player can release the card before that answer. The card is then held where it was dropped until the answer arrives.
- Cancelling puts the card back at its place in the hand.
- Spells without a target accept any place of the board. To check on all the spells.
- When ordering the deck, the `bottom` bucket is sent in the opposite order: its first card is the very last one of the deck.

### Effects

- The FX queue waits for the listeners of an event before it applies the state that follows, so animations stay in order.
- An answer to a choice can be lost along with the connection: `live-choices.ts` asks again when the client is initialized while the game still waits for it.
- Reconnecting, rewinding a replay and coming back from a hidden tab can replace the whole state during an animation. Whatever is playing has to stop cleanly and show the new state.
- A defender that strikes back always does it at the same time as the attacker: no card strikes first today.
- A secret shows a "!" where it's set, then its card, then its effect.

## 4. What the prototype didn't have

Done: the visuals of the 11 keywords (`BoardCardKeywordFX`), card skins, areas of effect and confirming several targets, the revealed hand of the opponent, the battle log with real data, menu button, keyboard shortcuts, error window, sounds, choices that wait for the versus screen.

The tutorial (step 6) added:

- The ids its steps look for: hands and their cards, victory points, influence, Locations, reserve, mana, deck and piles.
- A layout with a single battlefield, for `basics`, `steel-and-shadow` and `supply-lines`.
- Parts of the screen that a mission hides at first (`useHiddenParts.ts`), and inputs that a step refuses, with a notice.
- Its own overlays in `packages/client/src/tutorial/guide/`: the current ones stay for the current `GameScene`.

Not tried yet: a mission played to its natural end on the new screen, and `basics` past its fifth step.

## 5. Where it goes

- `packages/client/src/game/battle/`: the screen itself.
- `packages/client/src/game/battle/live/`: what connects it to the real game.
- `packages/client/src/game/components/GameSceneV2.vue`: the scene, with the menu, the errors and the end of the game. The sandbox rebuilds `LiveBattle` when it changes sides, so what has to outlive that belongs in the scene, like the history of the log.

`GameScene` is used by `AIGame`, `Sandbox`, `PVPGame`, `SpectatorGame`, `ReplayGame` and `Tutorial`. The order is AI and sandbox, then PvP, spectator and replays, then the tutorial.

The tutorial and the `run-client` driver find elements by their ids (`#board`, `#board-space-<id>`, `#hand-<playerId>`, the pass button). `GameSceneV2` has to keep them.

## 6. What must not regress

- Landscape only on phones.
- Cards are drawn at their final size with `--pixel-scale`, never enlarged with a transform. A tilted card has no `filter` and no `preserve-3d`: both blur its text.
- Facing columns line up: about 20 cards care about the unit in front or next to them.
- Player-facing text says Location, never "destiny".
