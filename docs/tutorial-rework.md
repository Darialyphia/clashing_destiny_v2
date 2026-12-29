# Tutorial rework

**Status:** the cards and the six missions are built. None of it has been tested with new players.

Replaces the narrative, the mission scripts and the card set of `docs/tutorial-plan.md` (sections 1, 3, 5, 6 and 7) once agreed. The foundations built for it (`runScript`, retries, goals, tutorial AI, objective tracker) stay.

**Decided:**
- Separate exercises replace the continuous story.
- Artifacts and the Reserve each get a real exercise, including why the Reserve gives more mana. Flanking is left out, but the rule that minions can't go from one battlefield to the other is taught.
- The last mission has to be won. Its AI can be made weaker if needed.
- The tutorial cards are redone to look like the real game, and stay simple. Argeon and Kaleos are among them.

## 1. What goes wrong today

| Feedback | Cause in the current missions |
|---|---|
| Mana isn't explained | Missions 1 and 2 have free cards that the script hands out, so players learn a wrong rule for two missions. Mission 3 then covers Supply in two boxes. Drawing up to 5 is half a sentence, said after it has happened. |
| Off-faction isn't explained | One line, "He is no Lyonar". It never says what makes a card Off-faction, and the missing mana changes nothing in that turn. |
| Secrets aren't explained | The cost in two parts is explained after the Secret is placed. Nothing says that a Secret doesn't trigger when its player can't pay the rest. |
| Players are made to misplay | M2 orders an attack that gives the turn away (scoring would win it 2 to 1). M3 refuses to let ready minions score on turn 2. M4 passes turn 1 with 10 mana and a full hand, then passes turn 2 with a ready Knight. |
| Kaleos doesn't play his cards | In M4 he holds 4 playable cards with 10 mana for two turns. In every puzzle his AI is told never to play a card. |
| The cards aren't like the real ones | See section 4. |

The misplays and Kaleos's passivity have one root: **each mission is a single continuous game**. Going from the position that teaches A to the one that teaches B needs filler turns, where both sides have to play badly.

The rules page players fall back on is also outdated: it describes a "Resource action" that no longer exists and 40-card decks, and never mentions Off-faction or Secrets.

## 2. Principles

1. **Exercises, not a story.** Each is a new position, with one goal and one idea. No filler turns.
2. **The best play is the lesson.** An exercise is only valid if the play it teaches wins, and the lazy play loses.
3. **Never show a false rule.** Mission 1 has no cards in hand at all. From the first card on, cards cost mana, and hands and mana follow the real rules.
4. **Kaleos plays to win.** He only passes when he has nothing useful left, and the player can see it: no mana, or no ready minion. To keep a turn small, start it in the middle ("both players have spent their mana") rather than having him hold back.
5. **Rule first, then try, then why.** State the rule, let the player act, and say after a failure which rule caused it.
6. **Guide a gesture once.** The first move, score, attack, card, Secret and Artifact are guided. After that, the player is free and the goal does the teaching.
7. **Same words as the cards.** "Minion", not "soldier".

## 3. Voice

- **Rule box** (new, no speaker): a title and one or two plain sentences, with live numbers. It stays general (no "2 to 2"), as the rules seen so far can be opened again during the mission.
- **Lieutenant:** what to look at or do now, in one line. Never a rule.
- **Kaleos:** one line when a mission starts, one when it ends. Never during an exercise.

> Before: "He is no Lyonar: an OFF-FACTION card gives 1 less SUPPLY. But he fights well: PLAY him."
>
> After: **Off-faction.** Your deck is Lyonar. A card from another faction, unless it is Neutral, gives 1 less Supply. This hand gives 2 + 2 + 2 + 1 + 1 = **8 mana**.

## 4. Cards

### What the real cards look like

From the 163 collectable minions:

| Cost | 2 | 3 | 4 | 5 | 6 | 7 | 8 |
|---|---|---|---|---|---|---|---|
| Average influence/attack/health | 1.4/1.6/1.8 | 1.5/1.9/2.8 | 1.7/2.2/3.6 | 1.8/2.8/4.2 | 2.1/3.3/4.9 | 2.3/3.7/6.0 | 1.9/4.8/6.3 |

- 150 have 1 or 2 influence, 12 have 3, one has 0. **None has 4 or more.** Most of those with 3 cost 6 or more.
- The most expensive costs 10.

Against that, the tutorial has a 3-cost minion with 4 influence, a 4-cost one with 3, and minions costing 12 and 15. It also **reuses real names with other stats**: its Windblade Adept costs 3 and has no ability, while the real one, which is in the starter deck, costs 2 and has Zeal. Its Silverguard Knight costs 4 for 3/1/4, the real one 3 for 2/0/4. Its Holy Immolation and Arclyte Regalia differ from the real ones too.

### New set

Rules for the set: 1 or 2 influence (3 only on the 8-cost ones), stats close to the averages above, at most one line of text, no keyword except Reserve, and **no name taken from a real card**. Argeon and Kaleos are the exception: they are cards of the set with the stats of the real ones, and a simpler effect.

The cards are in `packages/engine/src/card/sets/tutorial/`. The old ones are gone, along with the missions that used them.

**Player, Lyonar**

| Card | Cost | Stats | Text | Role |
|---|---|---|---|---|
| Outpost Recruit | 2 | 2/1/2 | | cheap scorer |
| Outpost Lancer | 3 | 2/2/3 | | all-rounder |
| Outpost Striker | 3 | 1/3/2 | | fighter |
| Outpost Guard | 4 | 2/1/5 | | survives |
| Outpost Cavalier | 4 | 2/3/3 | | |
| Outpost Captain | 5 | 2/3/5 | | |
| Outpost Champion | 8 | 3/5/7 | | the big one |
| Argeon Highmane | 8 | 3/4/6 | On Enter: your other minions get +1/+0/+0 this turn. | the hero: exercise 3B and Mission 6 |
| Quartermaster | 3 | 1/1/3 | On Enter: Reserve a card. | Reserve |
| Focused Strike | 2 | spell | Deal 2 damage to an enemy minion at a battlefield. | |
| Hidden Ward | 3 | Secret | When an enemy minion attacks here, deal 3 damage to it. | |
| War Banner | 3 | Artifact, durability 2 | Instant, 1 mana, once per turn: give an ally minion +1/+1/+0 this turn. This loses 1 durability. | |
| Songhai Deserter | 2 | 2/2/2 | | Off-faction: 1 Supply |

**Kaleos, Songhai**

| Card | Cost | Stats | Text |
|---|---|---|---|
| Xaan Initiate | 2 | 2/1/2 | |
| Xaan Blade | 3 | 1/3/2 | |
| Xaan Watcher | 3 | 1/2/4 | |
| Xaan Raider | 4 | 2/3/3 | |
| Xaan Guardian | 5 | 2/3/5 | |
| Kaleos Xaan | 5 | 2/4/4 | On Enter: deal 2 damage to an exhausted enemy minion. (Mission 6) |
| Xaan Snare | 3 | Secret | When an enemy minion scores here, deal 3 damage to it before its influence counts. |

All other cards have 2 Supply. The Striker and the Lancer carry the main lesson of the real game: **some minions score, others fight for them.** Art comes from existing sprites.

## 5. Missions

Six short missions rather than five: Artifacts and the Reserve don't fit into the previous split without crowding a mission.

| | Question | Teaches | Board | Target |
|---|---|---|---|---|
| 1. The Battlefield | How do I win a battlefield? | influence, scoring, exhaustion, initiative, passing, moving, attacking, strike backs, lasting damage | single, no hand | 4 min |
| 2. Cards and Mana | What can I afford? | cost, Supply, mana, unspent mana, replacing, drawing up to 5, spells | single | 5 min |
| 3. More Mana, Less Mana | What changes my mana? | Off-faction, Reserve | single | 5 min |
| 4. Two Battlefields | Where do I commit? | one point per battlefield, no crossing, Locations and their rotation | double | 6 min |
| 5. Artifacts and Secrets | What else can I play? | Artifacts, your Secret, his Secret | double | 5 min |
| 6. The Match | Can I put it together? | opening replace, full win condition | double, live rules | a full game |

Stats are influence/attack/health.

### Mission 1: The Battlefield

**1A. Score** (guided, one turn, player first)
- Player: a Lancer on the battlefield, another in the Base. Kaleos: an Initiate.
- Opens with a welcome of two sentences, which says what the game is about.
- Rule: *Scoring adds a minion's influence (highlighted on the card) to the battlefield. When the turn ends, whoever has more influence there gets 1 Victory Point.*
- The player scores: 2 to 0. Kaleos scores: 2 to 2.
- Rule: *A minion is ready when a turn starts. Once it has scored, it is exhausted: it turns grey, and can't do anything else until the next turn.*
- Rule: *Players take one action each, in turn. A tie gives no point.*
- The tie is the reason to bring in the second Lancer: move, then score, 4 to 2.
- Rule: *The turn ends when both players pass in a row.* The player passes and gets the point.

**1B. Attack** (free, one turn, player first)
- Player: Lancer 2/2/3, Striker 1/3/2. Kaleos: Initiate 2/1/2, Watcher 1/2/4. All ready.
- Rule: *Attacking also exhausts a minion: each turn, it attacks or scores.*
- Goal: win the battlefield.
- If everyone scores, it's 3 to 3. The Striker has to destroy the Initiate before it scores, then the Lancer wins 2 to 1.
- Kaleos's Watcher only scores here. Left to destroy the exhausted Striker instead, it would hand the turn to a player who only scores.
- After a failure: "A minion destroyed before it scores adds nothing. Which of yours loses the least by not scoring?"

**1C. Skirmish** (free, first to 2 Victory Points, 3 turns at most, player first)
- Player: Lancer, Striker, Guard. Kaleos: Blade 1/3/2, Watcher, Initiate.
- Rule: *A ready minion strikes back when attacked. An exhausted one doesn't. Damage stays from turn to turn.*
- The Blade hunts exhausted minions, so scoring has a price. When it finds none, it scores rather than let the turn end. Only scoring loses, and so does only attacking.

### Mission 2: Cards and Mana

Built: `packages/client/src/pages/missions/cards-and-mana.ts` (id `steel-and-shadow`, under which progress is saved).

One continuous game of up to 3 turns, since the point is what carries over from one turn to the next. First to 2 Victory Points.

**Turn 1: spend** (first card guided, then free, with a retry)
- Hand: Cavalier (4), Lancer (3), Recruit (2), Strike (2), Champion (8). Kaleos: a Watcher on the battlefield, a full hand and 10 mana, which he spends.
- Rules: *Cost*, then *Supply*. The Supply of each card appears over the hand, one after the other, then the total: 10 mana.
- The Lieutenant has the player play the Cavalier. Rules: *Spending mana* (its Supply isn't taken away), *Spells*.
- Goal: win the battlefield with the 6 mana left. The Cavalier alone isn't enough. A lost turn says why: minions that could still act, mana that was left, or cards played too late.

**Turn 2: refill**
- Rule: *Replacing cards*, next to the choice. The Lieutenant asks whether the Champion, which couldn't be afforded, is worth keeping.
- Rules: *Drawing cards* (the more you play, the more you draw), then *Unspent mana*, with the count shown again.
- From here on, free play: one more turn to win out of two, Kaleos first on turn 2. The Lieutenant's text follows the mana that is left.

In the simulation, a player who buys what they can afford wins, and one who never buys anything after turn 1 loses.

Not built: the count at the start of turn 3, without text.

### Mission 3: More Mana, Less Mana

Built: `packages/client/src/pages/missions/more-mana-less-mana.ts` (id `supply-lines`, under which progress is saved).

**3A. Off-faction** (free, one turn, with a retry)
- Hand: 2 Songhai Deserters (2), Lancer (3), Captain (5), Champion (8). Kaleos: a ready Raider and Initiate, no mana left.
- The count from Mission 2 plays and stops at 8. The player has seen 10 every turn: the gap raises the question, and the rule box answers it.
- Rule: *The emblem at the top right of a card is its faction. A card that isn't from your deck's faction has 1 less Supply, unless it is Neutral.*
- Goal: win the battlefield, where Kaleos scores 4. Both Deserters and the Lancer cost 7 and score 6. The Captain and the Lancer only tie, and the Champion scores 3: the cards that cost mana are also the ones that win.
- Rule, after the win: *Off-faction cards can go in any deck, but each one provides you 1 less mana while it's in your hand. Too many of them can cripple you!*
- There is no replace, so that the exercise stays one turn long.

**3B. Reserve** (the end of a turn, then the next one)
- The player leads 1 Victory Point to 0, first to 2, but this turn is lost: Kaleos has 6 influence, and the player has **3 mana left**. Hand: Argeon (8), Cavalier (4), Lancer (3), Quartermaster (3).
- Rule: *To Reserve a card is to put the top card of your deck in your Reserve, face down. When the next turn starts, your Reserve is added to your hand, giving you more mana to work with.* Then: *You cannot Reserve cards manually. Only other card effects can do that.*
- The Lancer and the Quartermaster cost the same. The Lieutenant has the player play the Quartermaster, who can then move in before the player passes.
- The replace of turn 2 refuses to put back Argeon or the Cavalier.
- Rules, on turn 2, with the count: *Reserved cards join your hand after you have drawn up to 5: with one, you have 6 cards and 12 mana.* Then *When to Reserve*: when the current turn can't be won, or to afford expensive cards sooner.
- Goal: win turn 2, which decides the game (with a retry). Kaleos's three Initiates score 6. Argeon and the Cavalier, played together, score 8 with the Quartermaster. Small minions score 5, and the Champion with the Cavalier ties at 6.

### Mission 4: Two Battlefields

Built: `packages/client/src/pages/missions/two-battlefields.ts` (id `two-fronts`, under which progress is saved).

**4A. Split your minions** (free, one turn, no cards, with a retry)
- Left: a Location giving minions there +1 influence. Right: no effect. Kaleos has scored 2 on each side, and his minions are exhausted.
- Player: a Lancer already on the left, a Recruit and a Striker in the Base.
- Rules: *Each battlefield gives its own Victory Point. Minions only fight and score on theirs. A Location affects both players.*
- Rule: ***Minions can't go from one battlefield to the other.** They have to go back to the Base first, and a minion moves only once per turn: changing battlefields takes two turns.* Shown on the board, with arrows for the path and the forbidden one.
- Goal: win both battlefields. The Lancer is stuck on the left, where it wins 3 to 2 on its own. Both others have to go right, and win 3 to 2. A failure shows the score of both sides.
- Rule, after the win: *Winning by 1 or by 5 gives the same Victory Point.*
- Dragging a minion to the other battlefield answers with the rule, here and in every game.

**4B. Skirmish** (first move guided, then free, live hand, mana and rotation, first to 3 Victory Points, 4 turns at most)
- Starts with a Lancer on the left, against a Raider and a Watcher. Kaleos has 3 mana left, the player 10.
- Rule, given **before** the first move, with arrows on the board: *When a new turn starts, the right Location leaves, the left one takes its place, and a new one comes in on the left. Minions stay where they are.*
- The Lieutenant has the player move the Lancer back to the Base: it can go right next turn, when the +1 influence Location gets there.
- Then free play. The Lieutenant names the Location that will be on the right next turn.
- Sending everything to one battlefield doesn't win: at best, it trades one point for one point every turn.

### Mission 5: Artifacts and Secrets

Built: `packages/client/src/pages/missions/artifacts-and-secrets.ts` (id `artifacts-and-secrets`).

Three exercises, each one turn that has already started, on **both battlefields** like the mission before it. The goal is always the same: win both.

**5A. Artifact** (first card guided, then free, with a retry)
- Player: 4 mana, the War Banner (3) and a Captain (5) in hand. Left: a Lancer, against an exhausted Initiate and 2 influence. Right: a Recruit and a Striker, against a ready Raider. Kaleos has no mana.
- Rules: *Artifacts* (played in the Base, stays, can't be attacked), *Artifact abilities* (once per turn, for mana), *Instant* (you act again right away).
- The right is won 3 to 2 without help, the left is a 2 to 2 tie: the Banner has to go to the Lancer, before it scores.
- Rule, after the win: *Durability*, with the Banner highlighted at 1.

**5B. Your Secret** (first card guided, then free, with a retry)
- Player: 6 mana, a Hidden Ward (3), a Lancer (3) and a Cavalier (4) in hand, two Recruits on the left. Kaleos: a ready Blade on the left, with an exhausted Initiate and 2 influence, and a Watcher in the Base that goes right. No mana.
- Rules, **before** it is placed: *Secrets* (face down, triggers by itself, once, on its battlefield), *The cost of a Secret* (1 mana to place it, the rest when it triggers, and no trigger without it).
- Once placed, the counter shows 5 mana, and a purple 2: what the Ward still needs. It turns red when there isn't enough left. It is there in every game, not only in the tutorial.
- The right needs a minion. The Lancer leaves the 2 mana, the Cavalier leaves 1: the Ward stays silent, a Recruit dies before it scores, and the left is a tie.
- Rule, after the win: *Keeping mana* (lost if the turn ends first, but the Secret stays).

**5C. His Secret** (free, with a retry)
- Player: no mana, a Recruit and a Captain on the left, a Lancer in the Base. Kaleos: a Xaan Snare and 3 influence on the left, 1 on the right, no ready minion, and **2 mana he hasn't spent**.
- Rule: *You see that your opponent has a Secret, but not which one. If they keep some mana, expect it to trigger.* The Lieutenant points at the 2 mana, then says what this one does.
- The Captain scores first and survives, then the Recruit: 4 to 3. The Lancer wins the right. If the Recruit or the Lancer scores first on the left, it dies without scoring, and one of the battlefields is lost.
- First to 2 Victory Points: winning both ends the mission.

### Mission 6: The Match

A real game with live rules: 7 Victory Points or the lead after 8 turns, a shuffled deck, the opening replace. The opponent is the game's real AI. Both decks are made of the cards of the previous missions.

- **It has to be won.**
- No scripted turns. The Lieutenant gives short reminders, once each, the first time that they matter: the opening replace, the Quartermaster, the War Banner, the Hidden Ward, Kaleos's first Secret, the last turn. They are the `reminders` of the step.
- The Rules list holds the rules of all the missions.
- **Kaleos gets easier after each defeat.** The first match has the same shuffle for everyone, then each defeat brings another one.
- What makes him easier is **a deck with less influence**: few Initiates, many Blades and Watchers. With cheap Initiates he is as strong as with Guardians. Playing his second or third best move hardly changes who wins, but it makes him less precise. He hardly ever passes with something useful to do: over about 50 matches, he missed a score that mattered twice.

Measured AI against AI, 32 games for each number. The two stand-ins for a beginner are the tutorial AI, which follows simple rules, and the real AI playing one of its five best moves at random half of the time:

| Match | Kaleos's deck (influence 2, influence 1, Secrets) | Mistakes | Tutorial AI wins | Sloppy AI wins |
|---|---|---|---|---|
| First | 7, 21, 2 | 25% | 63% | 53% |
| Second | 5, 24, 1 | 50% | 81% | 78% |
| Next ones | 2, 28, 0 | 50% | 97% | 100% |

These are for random shuffles. With the shuffle of the first match (24 games each), they win 83% and 75%, and the real AI at its best wins every time. A player who clicks at random loses against any version. **Measure again after a change to the decks**, and with new players: nothing says that they play like these two.

## 6. Checks on the exercises

Each position was run through a small model of the rules, **not the engine**. "Best play" means the opponent plays perfectly. "Random" is a player who clicks at random against the tutorial AI.

| Exercise | Winnable against best play | Openings that keep the win | Random | What fails |
|---|---|---|---|---|
| 1A (guided) | yes | 3 of 5 | 36% | |
| 1B | yes | 1 | 3% | only scoring, only attacking |
| 1C | not computed; yes against the tutorial AI | 16 of 16 | 17% | only scoring, only attacking |
| 2, turn 1 | not computed; yes against the tutorial AI | 6 of 6 | 14% | the Champion alone, playing nothing |
| 3A | not computed; yes against the tutorial AI | 3 of 5 | 1% | the Captain and the Lancer, the Champion |
| 3B | not computed; yes against the tutorial AI | | about 1% | the Lancer rather than the Quartermaster, small minions, the Champion |
| 4A | yes | 3 of 8 | 2% | any other split |
| 4B | not computed; yes against the tutorial AI | | about 20% | everything on the same battlefield |
| 5A | not computed; yes against the tutorial AI | | | no Banner, the Banner on the right, or after the Lancer has scored |
| 5B | not computed; yes against the tutorial AI | | | buying the Cavalier, leaving the right empty |
| 5C | not computed; yes against the tutorial AI | | | the Recruit or the Lancer first on the left |

Mission 1 was then built and played in the engine and in the browser: 1B fails when everyone scores, and 1C is lost by only scoring.

Mission 5 changed when it was built: its rows come from the engine simulation, not from the model.

Known gaps:
- A single battlefield only has 3 spaces, so Mission 2 may feel cramped by turn 3.

## 7. What has to be built

1. **Card set** (section 4): done. The old cards are removed.
2. **Exercises:** done. A step with `newGame` starts a new game, `endsWithTexts` moves on when its texts have been read, and `getFailureReason` says which rule caused a failure.
3. **Rule box:** done. A text box with a `rule` instead of a `speaker`, and a Rules button that lists the ones seen so far.
4. **Mana count:** Supply lighting up card by card into the mana total, with Reserved cards joining last. The live game only shows the final number, so this helps there too, as does the detail when hovering the mana.
5. **Mana kept for a Secret** on the mana counter: done, in every game.
6. **Real AI in a mission:** done. `startMatchAi` (`packages/engine/src/tutorial/v2/match-ai.ts`) waits for the board to show each move, and takes a `mistakeChance`.
7. **Fair play test:** done for Mission 6. The simulation fails when Kaleos passes with an affordable minion, or ends a turn without a score that would have changed the result. In 90 matches AI against AI, he did the first once.
8. **Rules page:** nothing in the new client links to it until it is up to date. Rewrite the resource chapter, add Off-faction, the Reserve and Secrets, fix the deck size.
9. **Sixth mission id** in the API: done. An account that has won the last mission counts as done, even with a mission added since.

Suggested order: the cards, 2 and 3, then Mission 1 alone, tested with new players before writing the others. The rules page can be fixed right away.
