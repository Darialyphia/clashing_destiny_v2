# Tutorial plan

The rules have changed a lot since the tutorial missions were written: hand-based mana, Reserve, Off-faction, rotating Locations, no levels. The old *Resources*, *Artifacts & Secrets* and *Locations* missions taught the old supply/affinity system and are deleted; *Basics* is rewritten as Mission 1. This plan rebuilds the tutorial from scratch: 5 mandatory missions, the foundations they need, and the hooks for "win this turn" puzzles.

Where this plan and `docs/RULEBOOK.md` disagree, the engine and `docs/rulings.md` win (the rulebook is being rewritten).

---

## 1. Goals and principles

- **Teach the rules and the card types, not the keywords.** Keywords and faction strategies are taught by puzzles (section 9). Missions introduce one keyword only where a rule needs it (Flanking, for switching battlefields).
- **Every mission is fun to play, not just to read.** Each one alternates guided beats with free play sessions where the player can make mistakes, lose and retry.
- **Short.** All 5 missions are mandatory for new accounts. Target: Mission 1 about 5 min, Missions 2–4 about 6–8 min each, Mission 5 is a real game.
- **Progressive disclosure.** Rules and UI elements are turned on one mission (or one beat) at a time, using engine config overrides and `ui.displayedElements`.
- **Learn by consequence.** At least once per mission, something goes wrong and is explained afterwards, instead of being warned about beforehand.
- **Act within 10 seconds.** Every mission opens with units already on the board. At most 2 dialogue boxes before the player's first action.
- Player-facing text says **Location**, never "destiny". Card text uses the stat order influence/attack/health: `+1/+2/+0` is +1 influence, +2 attack.

### Shape of a mission

1. **Hook:** Kaleos makes a move; the Lieutenant reacts.
2. **Guided beats:** one concept each, each ending with the player doing it. The instruction box can't be advanced with "next": it advances when the action is done.
3. **Free play A (puzzle):** one turn, one clear goal, limited pieces. Failing (the turn ends without the goal) offers a retry from the start of the turn.
4. **Free play B (skirmish):** a few turns against the tutorial AI. Losing offers a retry from the start of the skirmish.

Not every mission needs both A and B, but every mission has at least one.

---

## 2. Rules recap (what the missions must match)

From the engine's live defaults (`packages/engine/src/config.ts`):

- **Board:** each player has a Base (6 slots) and 3 slots on each of 2 battlefields. Minions are summoned to the Base and can't be attacked there.
- **Initiative:** players alternate actions: play a card, move, score, attack, pass. Every action gives the initiative to the opponent unless the card has Instant, Instant Move or Instant Attack. The turn ends when both players pass in a row. The first player alternates each turn.
- **Movement:** a ready minion can move once per turn between the Base and a battlefield. Exhausted minions can't move. Switching battlefields goes through the Base, so it takes 2 turns unless the minion has Flanking.
- **Scoring:** the minion exhausts and adds its influence to its battlefield. Influence stays even if the minion dies, and resets at the start of each turn. At the end of the turn, each battlefield gives 1 VP to whoever has more influence there; a tie gives nothing.
- **Combat:** a minion attacks enemies on its own battlefield and exhausts. A ready defender strikes back, even if the attack kills it. Exhausted defenders don't strike back unless they have Vigilant. Damage stays until the minion leaves the board.
- **Mana:** at the start of each turn, a player may send up to 2 cards to the bottom of the deck, draws up to 5 cards, adds their Reserve cards to the hand, and their mana is set to the total Supply of their hand. Mana is a snapshot: playing a card doesn't change it. Unspent mana is lost at the end of the turn.
- **Off-faction:** a card whose faction is neither Neutral nor the Deck Faction has 1 less Supply (minimum 0). Loyalty X makes it cost X more.
- **Locations:** each battlefield has a Location that changes the rules there for both players. Each turn the right Location leaves, the left one slides right, and a new one comes in on the left.
- **Opening:** 5 cards; up to 3 can be replaced.
- **Win:** 7 VP, or the most VP after turn 8.

**Not taught:**
- **Levels and EXP:** an abandoned experiment. Hide `playerLevel` everywhere.
- **Effect chain and card speed:** both off in live games.
- **Loyalty:** a puzzle topic.
- **Keywords** beyond Flanking: puzzle topics.

---

## 3. Narrative and cast

- **The player is Argeon Highmane**, general of the Lyonar.
- **The Lieutenant** (name TBD) is Argeon's second-in-command. He speaks every instruction ("Commander, send me in!") and appears as a minion on the board in Mission 1, speaking from his card.
- **Kaleos Xaan**, general of the Songhai, is the antagonist. He taunts, and his taunts **announce threats** before they happen. For example, "My blades find the weary…" comes right before an Executioner punishes an exhausted minion. He fights with Songhai tricks: Secrets, fast strikes.
- Both generals exist as core cards with sprites (`argeon-highmane`, `kaleos-xaan`), which are reused as portraits. The Lieutenant reuses a Lyonar minion sprite (TBD, for example `arclyte-sentinel`).
- **Story arc:** Kaleos raids a Lyonar outpost (M1), escalates with assassins (M2), burns the supply lines (M3), splits the front (M4), and finally takes the field himself (M5), where Argeon does the same.
- **Tone:** short lines, at most 2 lines per box. Flavour never delays an action by more than 2 boxes.

---

## 4. Foundations (build these first)

### 4.1 Engine fix: exhausted minions can't move

`MinionCard.canMove` (`packages/engine/src/card/entities/minion.entity.ts`) only checks that the minion is on the board and that there's an empty space. The move input and the client rely on it, so the engine currently accepts moving an exhausted minion. Add the exhaustion check, with a test.

### 4.2 `runScript` input: fixes tutorial retries

**Problem.** A retry rebuilds the game from the input history recorded at the start of the step (`historyForCurrentStep` in `packages/engine/src/tutorial/v2/tutorial.ts`). Mission code that calls the engine directly is never replayed, so a retry produces a broken board. Basics does this with `generateCard`, `addToHand`, `playImmediatelyAt`, `moveManually` and `turnSystem.pass`.

**Fix.** A new input, `runScript { scriptId, args }`, recorded in the history like any other input:

- **Config flag `ALLOW_SCRIPTED_INPUTS`,** `false` by default. Tutorials, puzzles and the sandbox turn it on. Real games never do: the server passes `overrides: {}` (`packages/server/src/games-manager.ts`), and a client must never be able to set config overrides for a matchmade game.
- **Built-in operations** live in the engine and are shared by tutorials, puzzles and the sandbox. Examples: add a card to a hand, deck or Reserve; summon a minion at a space; place a Secret or Artifact; deal damage; exhaust or ready a minion; set influence, VP or mana; set the turn.
- **Mission scripts** are one-off scripts registered through the game options, for setups the built-in operations don't cover.
- **Arguments are plain JSON:** blueprint ids, card ids, space ids. Card ids must come out the same on replay, because later inputs refer to them. Add a test for this.
- **Rule for mission and puzzle code:** change state only through `dispatch`, either a normal input or a `runScript`. The opponent's scripted moves are normal inputs (`move`, `score`, `pass`…) dispatched for player 2.
  - Expose these through `ctx` helpers (`ctx.script(id, args)`, `ctx.opponent.move(...)`) so missions don't reach for engine methods.
  - In dev builds, replay each step's history in a hidden copy of the game and compare the state, to catch any direct mutation as soon as it happens.
- **Sandbox:** `packages/client/src/game/sandbox-worker.ts` also calls `generateCard` and `addToHand` outside the history. Moving it to the built-in operations makes sandbox sessions replayable. That's what makes puzzle authoring possible (section 9).

### 4.3 Dialogue text boxes

Every text box is dialogue. The current `TutorialTextBox` type is extended:

```ts
type TutorialTextBox = {
  text: string;
  speaker: { name: string; portrait?: string }; // portrait = blueprintId, its card sprite is shown
  anchor:
    | { type: 'screen'; left?: string; right?: string; top?: string; bottom?: string } // today's behaviour
    | { type: 'card'; card: (ctx) => AnyCard; placement?: Placement } // speech bubble pointing at a card
    | { type: 'element'; element: (ctx) => HTMLElement; placement?: Placement };
  // existing fields: onEnter, canManuallyAdvance / advanceCondition, gesture, hideDuringOpponentInitiative…
};
```

- `TutorialTextBox.vue` already positions boxes with floating-ui around a virtual point. For `card` and `element` anchors, use the real element as the reference, and add the `arrow` and `autoUpdate` middleware so the bubble follows a card while it moves or animates.
- **Card anchors resolve by card id when drawn,** not by holding the card object. After a retry, objects from the previous game are stale.
- A minion on the board speaks through a bubble on its own card, with no portrait needed. Speakers who aren't on the board (Argeon's Lieutenant in later missions, Kaleos) use a portrait with a screen or element anchor.
- **Boxes that ask for an action** have no "next" button (`canManuallyAdvance: false`). Bold the verb (**SCORE**, **ATTACK**), as Basics already does.
- On a retry, dialogue the player has already read is skipped up to the first box that asks for an action (the existing behaviour).

### 4.4 Objective tracker

A small, always-visible objective line for **free play**, such as "Have more influence than Kaleos when the turn ends".

- Controlled from code: `ctx.objective.show(text)`, `ctx.objective.update(text)`, `ctx.objective.hide()`.
- It's client UI state, not game state. A step sets it when it starts, so a retry restores it with no extra work.
- After a failed attempt, the step may update it with a hint (`ctx.retryCount > 0`).

### 4.5 Tutorial AI

The real AI (`packages/engine/src/ai`) isn't ready. The skirmishes use a **rule-based tutorial AI** instead: predictable on purpose, so players can learn its habits.

- Extract and generalise the AI written inline in Basics (about 150 lines) into a reusable module.
- **Per-card behaviour profiles,** for example:
  - an Executioner attacks the exhausted minion it can kill, and otherwise any exhausted minion;
  - a Shrine Keeper always scores;
  - an Initiate scores when behind and attacks otherwise.
- **General flow:**
  1. play affordable cards from hand by priority;
  2. move minions from the Base to the battlefield that needs them most;
  3. take actions by profile;
  4. pass.
  Mission 5 needs mana spending and both battlefields handled.
- Each mission picks the profiles its free play uses.

### 4.6 Shared goal helpers

Reusable checks for `solveCondition` and `failedCondition`, used by both missions and puzzles: win a battlefield this turn, win both battlefields, destroy a given card, reach N VP, win the game, a turn ended without the goal (`isFreePlayFailed`, generalised).

### 4.7 Onboarding flow

- **All 5 missions are mandatory** for new accounts.
- **Progress is saved per mission:** when a mission is won, the API records it for the account. Leaving mid-mission saves nothing.
- **Progress overlay:** a full-screen overlay when the game is launched outside the tutorial screens, while missions remain. It shows mission progress and a **Play next mission** button.
- **Skip mission:** an option in the settings menu during a mission. It ends the mission and records it as done.
- What unlocks after onboarding (ranked games, collection onboarding…) is out of scope.

---

## 5. UI and rules by mission

| | M1 | M2 | M3 | M4 | M5 |
|---|---|---|---|---|---|
| Board | single | single | single | double | double |
| `SHOULD_PAY_MANA` | false | false | **true** | true | true |
| Mana and Reserve UI | hidden | hidden | **shown** | shown | shown |
| Pass, VP, initiative UI | revealed during the mission | shown | shown | shown | shown |
| Battle log | hidden | hidden | hidden | shown | shown |
| Player level | hidden | hidden | hidden | hidden | hidden |
| Draw | scripted (`fixed`, 1) | scripted (`fixed`, 1) | up to 5 (`threshold`) | up to 5 | up to 5 |
| Per-turn replace | 0 | 0 | **2** | 2 | 2 |
| Opening replace | 0 | 0 | 0 | 0 | **3** |
| Deck Faction | none | none | **Lyonar** | Lyonar | Lyonar |
| Locations | 1, no effect | 1, no effect | 1, no effect | 2, no effect | **4 with effects, rotating** |
| VP to win / max turns | 2 / 4 | 3 / 5 | 3 / 5 | 4 / 5 | 7 / 8 (live rules) |
| Decks | unshuffled | unshuffled | unshuffled | unshuffled | unshuffled, curated order |

Missions 1–4 set `SHOULD_ROTATE_LOCATIONS: false`. Decks are unshuffled so the guided beats get known draws; Mission 5's order is curated to feel like a normal game.

---

## 6. Missions

Lines marked **L** are the Lieutenant's; lines marked **K** are Kaleos's. Dialogue is indicative.

### Mission 1: The Outpost

**Teaches:** moving from the Base to the battlefield, scoring, influence, VP, initiative, passing, playing a minion, attacking an exhausted enemy.

**Setup:** the Lieutenant in the player's Base. A Xaan Initiate on the enemy side of the battlefield.

1. **K:** "This outpost belongs to the Songhai now, Highmane." **L** (bubble on his card): "Not while I stand. Send me in, Commander!" The player **drags the Lieutenant to the battlefield**.
2. **L:** "Now plant our banner: drag me onto the Outpost." The player **SCORES**. The influence counter appears and the minion exhausts ("I've done my part this turn").
3. The Initiate scores too: a tie. The initiative indicator appears. **L:** "We each act in turn, one action at a time."
4. The pass button appears and the player **PASSES**. Kaleos passes and the turn ends. It's a tie, so no VP. Influence resets and minions are ready again.
5. **Turn 2:** a Windblade Adept is drawn. The player **plays it to the Base** (free, since mana is hidden) and moves it out. The enemy scores 2, and the player scores with both minions: 4 to 2. Pass: the VP gauge appears and fills.
6. **K:** "Then take *this*!" A Shrine Keeper (4 influence, 0 attack) moves in and scores. **L:** "It's spent itself. It can't fight back while exhausted. **ATTACK** it!" The Keeper is destroyed.

**Free play A (puzzle, turn 3).** Objective: *Have more influence than Kaleos when the turn ends.*
- Player: Lieutenant and Adept on the battlefield, Silverguard Knight in hand.
- Kaleos: 2 Initiates and a Shrine Keeper in his Base. AI profiles: Initiates move in and score; the Keeper scores.
- Lessons:
  - Kill the Keeper after it scores. Its influence stays, but it won't score again next turn.
  - Out-score Kaleos overall.
  - Don't pass while he can still act: passing isn't final if he acts afterwards.
- Winning the turn gives the second VP and wins the mission.

### Mission 2: Steel and Shadow

**Teaches:** attack and health; ready defenders strike back, even when they die; damage stays; the choice between scoring and staying ready; retreating to the Base; spells; On Enter; hovering to read a card.

**Setup:** a ready Windblade Adept (influence 2, attack 2, health 3) facing a ready Xaan Sentry (influence 1, attack 2, health 3).

1. **L:** "That Sentry is ready. It *will* strike back." The player **ATTACKS**: the Sentry drops to 1 health and the Adept to 1. Highlight both health values.
2. The rest of the turn is scripted short: both sides score, then pass. **Turn 2:** **L:** "Wounds don't heal between turns."
3. **Consequence beat.** **K:** "My blades find the weary…" An Executioner (attack 4, health 2) appears in Kaleos's Base. **L:** "Score with the Knight, Commander!" The player scores, the Executioner moves in and kills the exhausted Knight. **L:** "Exhausted, he couldn't strike back. But his influence still counts."
4. **L:** "Our Adept is hurt and the Executioner is hunting. Pull it back to the Base: they can't reach us there." The player **retreats** the Adept. It scores nothing this turn, but it survives.
5. A **spell** is drawn: True Strike. **L:** "Drag it onto the Executioner." It's destroyed.
6. The player draws a Sunstone Templar. **L:** "**Hover** any card to read what it does." Its On Enter finishes the wounded Sentry.

**Free play A (puzzle).** Objective: *Destroy every enemy minion this turn.*
- Enemies: an exhausted Shrine Keeper, a ready Executioner, a wounded Sentry.
- Player: 2 Adepts on the battlefield; a Templar and a True Strike in hand.
- The order matters: exhausted targets first, finish off with the spell, and don't trade an Adept into the Executioner's strike back.

**Free play B (skirmish, 2 turns).** Objective: *Win 2 more Victory Points.*
- AI profiles: Executioners hunt exhausted minions, Keepers always score, Initiates score when behind and attack otherwise.
- The lesson is about scoring carelessly, so the AI punishes it.

### Mission 3: Supply Lines

**Teaches:** Supply and mana, the mana snapshot, drawing up to 5, unspent mana is lost, Off-faction, per-turn replace, Reserve.

**Setup:** the player has 5 cards in hand and the mana display is shown.

1. **K:** "Your supply depots burn, Highmane." **L:** "From now on every soldier costs **mana**." Highlight the Supply on each card in hand: their total is this turn's mana.
2. The player plays a Windblade Adept, and mana goes down. **L:** "Its Supply was already counted this turn."
3. **Off-faction beat.** A Xaan Deserter is in hand, a Songhai card in a Lyonar army, showing Supply 1 instead of 2. **K:** "Traitor!" **L:** "He fights well, but he brings no supplies: cards from another faction give **1 less Supply**." The player plays him; he's strong for his cost.
4. **Consequence beat:** the player passes with mana left over. The Reserve zone shows mana resetting. **L:** "Mana you don't spend is lost at the end of the turn."
5. **Turn 2, per-turn replace.** The hand holds a card too expensive to ever play this mission (Sunforge Ballista). **L:** "Send what you can't use to the bottom of the deck." The player replaces it, then draws back up to 5.
6. **Reserve.** The player plays a Quartermaster: "On Enter: Reserve a card." The Reserve zone is highlighted, and the opponent only sees how many cards are in it. **L:** "Next turn it joins your hand: 6 cards, more mana."

**Free play B (skirmish, 3 turns).** Objective: *Win 2 Victory Points.*
- A Sunforge Colossus (cost 12) is in hand. A normal hand gives about 10 mana; one Reserved card lifts it to about 12.
- Kaleos fields tall Wardens that are hard to beat without it.
- It can be won without the Colossus, but it's harder. After a failure, the objective gains the hint "The Colossus needs 12 mana."

### Mission 4: Two Fronts

**Teaches:** two battlefields worth 1 VP each, fights stay on their own battlefield, giving up a battlefield, switching through the Base, Flanking, Secrets (yours and his).

**Setup:** the double board with two Locations that have no effect.

1. **K:** "Two outposts, Highmane. You cannot hold both." **L:** "Each battlefield gives a **Victory Point** to whoever has more influence there at the end of the turn. Minions only fight on their own battlefield."
2. Kaleos stacks the left battlefield. **L:** "We won't win the left this turn. Take the right cheaply." The player moves and scores on the right. The turn ends 1 VP each.
3. **Switching battlefields.** **L:** "To change battlefields, a soldier goes back to the Base first. That takes two turns. But our Azurite Lion has **Flanking**: it goes straight across." The player moves the Lion across.
4. **Your Secret.** An Executioner comes for the Knight on the right. **L:** "It is about to strike. Place Holy Immolation there, face down." The enemy attacks and the trap fires. **K:** "A trick… how very Songhai of you."
5. **His Secret.** Kaleos places a Secret on the right battlefield. **L:** "Kaleos hid something on the right. We only know it's there." Nobody scores on the right, so the turn ends 0–1: winning both battlefields in the puzzle must not reach 4 VP before the skirmish. This beat leads straight into the puzzle.

**Free play A (puzzle).** Objective: *Win both battlefields this turn.*
- Kaleos's Secret on the right is Veiled Snare: "When an enemy minion scores here, deal 4 damage to it before its influence counts." It kills any of the player's minions in this mission, so the first scorer adds nothing.
- The player doesn't have enough minions to be safe on both sides. The answer is to spring the trap with a cheap minion before scoring with the valuable one.

**Free play B (skirmish, 2 turns).** Objective: *Reach 4 Victory Points.*

### Mission 5: The Final Clash

**Teaches:** opening replace, Location effects and rotation, the Location deck, Artifacts, the full win condition. Then a real game.

**Setup:** live rules (section 5), curated decks.

1. **Opening replace.** **L:** "Before battle, you may replace up to 3 cards." The hand holds an obviously awkward card.
2. **Locations.** **L:** "This time the ground itself fights. **Hover** a Location to read it." Moonlit Pass: minions here have `+1/+0/+0`. Sunforge Arena: minions here have `+0/+1/+0`. "Both sides get the effect."
3. Turn 1 is played with light guidance. Objective: *Win at least one battlefield.*
4. **Turn 2, rotation.** The rotation is animated. **L:** "The Locations shift every turn: the right one leaves, the left one slides right, a new one comes in. Your soldiers stay put, but the ground under them changes. Plan a turn ahead." The new Location comes from a player's **Location deck**: "When you build a deck, you choose 4 Locations."
5. **Artifact.** **L:** "The Arclyte Regalia: **empower** a minion this turn." It works once per turn, costs 1 durability, and is Instant: the player keeps the initiative.
6. **K:** "Enough games." Kaleos plays his card. **L:** "Commander, it's time you took the field." Argeon Highmane is drawn and played.
7. **L:** "First to **7 Victory Points** wins. If no one gets there, whoever leads after the final turn wins."

**Free play B (rest of the match).** Objective: *Reach 7 VP, or lead after turn 8.*
- Played against the tutorial AI with Kaleos's curated deck.
- A loss offers a retry from the start of free play.

**As built** (`final-clash.ts`), where it differs from the beats above:
- Turn 1 is free play A: a gentle Kaleos (he only scores, and only on his Xaan Gardens, the right battlefield) and a retry if no battlefield is won.
- The Locations in play are Moonlit Pass and Xaan Gardens on turn 1, then Mistveil Marsh (turn 2) and Sunforge Arena (turn 3), as the rotation brings them. Each is explained as it comes in; the Location deck beat points at Mistveil Marsh, since the board has no Location deck pile to point at.
- The board starts empty, like a real game: the opening replace is the first action.
- Argeon can't be afforded on the Regalia's turn: Kaleos's "Enough games" closes turn 2, Argeon joins the Reserve (Mission 3), and is played first thing on turn 3. Kaleos answers with his own card, as free play starts.

---

## 7. Tutorial card set

All cards are rebuilt from scratch in the tutorial set (`packages/engine/src/card/sets/tutorial`, not collectable) at the hand-based mana scale. A hand of 5 gives about 10 mana and the average cost is about 4. Art is reused from core cards. Stats below are starting values, to be tuned during implementation.

Stats are given as **cost / Supply** and **influence / attack / health**.

### Player (Lyonar)

| Card | Type | Cost / Supply | Infl / Atk / HP | Text | Missions | Art from |
|---|---|---|---|---|---|---|
| The Lieutenant | Minion | 3 / 2 | 2 / 2 / 3 | — | M1 | `arclyte-sentinel` (TBD) |
| Windblade Adept | Minion | 3 / 2 | 2 / 2 / 3 | — | M1–M5 | `windblade-adept` |
| Silverguard Knight | Minion | 4 / 2 | 3 / 1 / 4 | — | M1–M5 | `silverguard-knight` |
| Sunstone Templar | Minion | 3 / 2 | 1 / 2 / 3 | On Enter: deal 1 damage to an enemy minion. | M2–M5 | `sunriser` |
| True Strike | Spell | 2 / 2 | — | Deal 2 damage to an enemy minion. | M2–M5 | `true-strike` |
| Xaan Deserter | Minion (Songhai) | 2 / 2 | 2 / 3 / 2 | — (Off-faction in a Lyonar deck: Supply 1) | M3 | `kaido-assasin` |
| Quartermaster | Minion | 3 / 2 | 1 / 1 / 3 | On Enter: Reserve a card. | M3–M5 | `mana-forger` |
| Sunforge Ballista | Minion | 15 / 2 | 3 / 5 / 8 | — (the card to replace) | M3 | `war-exorcist` (what core's Sun Lion Priest uses) |
| Sunforge Colossus | Minion | 12 / 2 | 5 / 6 / 9 | — | M3, M5 | `ironcliffe-guardian` |
| Azurite Lion | Minion | 4 / 2 | 2 / 2 / 4 | Flanking. | M4–M5 | `azurite-lion` |
| Holy Immolation | Secret | 3 / 2 | — | When an enemy minion attacks at this battlefield, deal 3 damage to it. | M4–M5 | `holy-immolation` |
| Arclyte Regalia | Artifact | 3 / 2 | — | Ability (1 mana, once per turn): Instant. Give an ally minion `+1/+1/+0` this turn. This loses 1 durability. Durability 2. | M5 | `arclyte-regalia` |
| Argeon Highmane | Minion | 8 / 2 | 3 / 4 / 6 | On Enter: your other minions have `+1/+0/+0` this turn. (Minions enter in the Base, so the buff can't be limited to one battlefield.) | M5 | `argeon-highmane` |

### Enemy (Songhai)

| Card | Type | Cost / Supply | Infl / Atk / HP | Text | Missions | Art from |
|---|---|---|---|---|---|---|
| Xaan Initiate | Minion | 2 / 2 | 2 / 1 / 2 | — | M1–M5 | `calligrapher` |
| Shrine Keeper | Minion | 3 / 2 | 4 / 0 / 2 | — | M1–M3 | `eternity-painter` |
| Xaan Sentry | Minion | 3 / 2 | 1 / 2 / 3 | — | M2–M5 | `lantern-fox` |
| Executioner | Minion | 4 / 2 | 1 / 4 / 2 | — | M2–M5 | `dagger-kiri` |
| Kaleos's Warden | Minion | 5 / 2 | 2 / 3 / 6 | — | M3–M5 | `keshrai-fanblade` |
| Veiled Snare | Secret | 3 / 2 | — | When an enemy minion scores here, deal 4 damage to it before its influence counts. | M4–M5 | `counterstrike` |
| Kaleos Xaan | Minion | 7 / 2 | 2 / 5 / 5 | On Enter: deal 2 damage to an exhausted enemy minion. | M5 | `kaleos-xaan` |

### Locations

| Location | Effect | Missions |
|---|---|---|
| Silverguard Outpost | — | M1–M4 |
| Windcliffe Watch | — | M4 |
| Moonlit Pass | Minions here have `+1/+0/+0`. | M5 |
| Sunforge Arena | Minions here have `+0/+1/+0`. | M5 |
| Xaan Gardens | Ready minions here can't be attacked. | M5 |
| Mistveil Marsh | When a minion scores here, its owner draws a card. | M5 |

Each player's Location deck in Mission 5 holds 2 of these: Moonlit Pass and Sunforge Arena for Argeon, the other 2 for Kaleos. The existing tutorial cards and the old Bloodbound cards are replaced by this set.

---

## 8. Mission files

- Missions live in `packages/client/src/pages/missions/`, one file per mission, chained with `nextMission` and listed in `missions` (`index.ts`).
- `basics.ts` is rewritten as Mission 1. `resources.ts`, `artifacts-secrets.ts` and `locations.ts` are deleted once their replacements exist.
- Mission code follows the rule from section 4.2: state changes only through `dispatch` or `runScript`.

---

## 9. Puzzles ("win this turn")

Separate from the missions, two families:

- **Teaching puzzles:** one keyword or one faction strategy each (Zeal, Backstab, Overwhelm, Protector, Loyalty…), with Lieutenant dialogue.
- **Challenge puzzles:** harder, no hand-holding; rewards come later.

**Puzzle definition:**
- setup history (a list of `runScript` operations);
- card aliases;
- config overrides;
- steps (dialogue, objective, goal, failure condition);
- opponent responses (dispatched inputs), if any.

Puzzles run on the same step engine as the missions.

**Authoring, in two stages:**

1. **Stage 1: board from the sandbox, text in code.** The author builds the position in the sandbox, which records every edit as a `runScript` (section 4.2). An export gives a puzzle skeleton: the setup history, plus **aliases** the author gives to cards (`kaleos`, `decoy`…). Dialogue, objectives and goals are written in code with the shared goal helpers (section 4.6), and refer to cards by alias, never by generated id.
2. **Stage 2, only if puzzle volume calls for it: a puzzle editor in the sandbox.** Click a card to attach a speech bubble, pick a goal from a list, record the opponent's responses by playing them. It exports the same format, so stage 1 puzzles keep working.

How puzzles unlock relative to onboarding is out of scope for now.

---

## 10. Implementation order

Each item is roughly one issue.

1. Engine: exhausted minions can't move (section 4.1).
2. Engine: `runScript` input, `ALLOW_SCRIPTED_INPUTS`, built-in operations, test that card ids are the same on replay, dev-only replay check (section 4.2).
3. Tutorial runtime: `ctx` helpers for scripts and opponent inputs. Migrate Basics' setup to them to prove retries work.
4. Sandbox: record its edits as `runScript` operations.
5. Client: dialogue text boxes with speakers, portraits and card anchors (section 4.3).
6. Client: objective tracker (section 4.4).
7. Tutorial AI with behaviour profiles (section 4.5), plus shared goal helpers (section 4.6).
8. Tutorial card set and Locations (section 7).
9. Missions 1 to 5, one issue each (section 6). Delete the old mission files.
10. Onboarding: API mission progress, progress overlay, skip mission in settings (section 4.7).
11. Puzzles: sandbox export, puzzle runner, first teaching puzzles (section 9).

---

## 11. Open questions

- The Lieutenant's name and portrait.
- Final stats of the tutorial card set: tune by playing each free play several times.
- Whether a skirmish retry should restart from the start of the skirmish or from the start of the last turn played. The plan assumes the former, because a lost position may be unwinnable from the last turn.
- ~~How much of Mission 5's guidance should survive retries.~~ Settled: none. A retry only restarts the free play that failed (turn 1, or the rest of the match from turn 3), with its intro dialogue skipped; the guided beats of turns 1–3 are never played twice.
