# Clashing Destiny

A collectible card game: players build decks from a collection of cards they earn, buy and open from packs.

## Language

### Collection

**Rarity**:
How scarce a collectable card is, ranked Common < Rare < Epic < Legendary.
_Avoid_: Tier, quality

**Foil**:
A cosmetic variant of a card, tracked separately from the regular version in a player's collection.
_Avoid_: Shiny, holo, premium card

### Booster packs

**Booster Pack**:
A sealed bundle of cards from one set, whose contents are fixed when the pack is acquired and hidden until it is opened.
_Avoid_: Pack (alone), booster (alone), loot box

**Reroll**:
A free, optional, once-per-pack exchange of one card in a booster pack for a random different card of the same or a higher rarity.
_Avoid_: Mulligan, redraw, swap

**Pull Rates**:
The published chances of each rarity appearing in a booster pack slot.
_Avoid_: Drop rates, odds

**Reroll Rates**:
The published chances of a reroll landing on each rarity, given the rarity of the card being rerolled; tuned independently of pull rates.
_Avoid_: Upgrade odds, reroll odds

### Resources

**Mana**:
The resource a player spends to play cards and use abilities; set once per turn to the total Supply of the cards in their hand after the turn's draw, and lost at end of turn.
_Avoid_: Energy, gold, resources (alone)

**Supply**:
A card's mana contribution while it is in its owner's hand when Mana is set; never below 0.
_Avoid_: Mana Supply (in player-facing text), yield, pitch value

**Reserve**:
A player's zone of face-down cards set aside to join their hand at the start of their next turn, after the draw and before Mana is set; to reserve a card is to put it there.
_Avoid_: Supply zone, stash, banked cards

### Rewards

**Gold**:
The currency players earn by playing and spend in the shop; never used during a game.
_Avoid_: Coins, money

**Matchmaking Game**:
A game whose players were paired by matchmaking, as opposed to a Lobby game or a Friendly Challenge; the only kind of game that gives Gold.
_Avoid_: Ladder game

**MMR**:
A player's skill rating, shown to players and used by matchmaking to pair players of similar skill; computed with Glicko-2 and changed only by Matchmaking Games that end with a winner. In code, a player's **Rating** is their MMR together with the Glicko-2 deviation and volatility behind it.
_Avoid_: Elo, rank, ladder points

**Game Reward**:
The Gold a finished Matchmaking Game gives each of its players, more for the winner; capped per player and per UTC day, and not given for games that end too early.
_Avoid_: Match bonus, game payout

**End Reason**:
Why a game ended: a player reached the Victory Point goal, the last turn ended (most Victory Points wins), or a player surrendered. Turn timers never end a game: running out of time only passes.
_Avoid_: Win condition (the rule, not the outcome), timeout

**Game Result**:
How a finished game went for one of its players: victory, defeat or draw (no winner); recorded on the player's side of the game when it finishes.
_Avoid_: Outcome, score

**Daily Login Reward**:
The Gold a player gets the first time they open the game on a UTC day.
_Avoid_: Daily bonus, login streak

### Deckbuilding

**Deck Faction**:
The single faction a deck is built for; cards of other factions may still be included.
_Avoid_: Main faction, deck color

**Off-faction**:
Describes a card whose faction is neither Neutral nor the Deck Faction of the player who has it; such a card has 1 less Supply.
_Avoid_: Splash card, foreign card

**Loyalty**:
A keyword, Loyalty X, that makes a card cost X more while it is Off-faction.
_Avoid_: Faction tax, allegiance

**Board Skin**:
A cosmetic for a player's side of the board, called a Board in the shop: owned by a player, chosen for each of their decks, and seen by both players and the Spectators. It never changes the rules.
_Avoid_: Playmat, background, arena

### Social

**Friend**:
Another player with whom a Friend Request has been accepted; the relationship is mutual.
_Avoid_: Buddy, contact, follower

**Friend Request**:
An invitation from one player to another to become Friends, addressed by username.
_Avoid_: Friend invite

**Block**:
What a player does to another to have nothing more to do with them: it ends their friendship, and the blocked player's Friend Requests and Emotes never reach the blocker. It goes one way, lasts until the blocker lifts it, and the blocked player is never told.
_Avoid_: Ban, ignore, mute

**Friendly Challenge**:
An invitation from one Friend (the challenger) to another (the challenged) to play an unranked game together.
_Avoid_: Duel, invite, friendly match

**Conversation**:
The history of messages between two players; it outlives their friendship, but only Friends can add to it.
_Avoid_: Chat, thread, DM

**Emote**:
A small picture that says something: a player sends it to their opponent during an online game, where the Spectators see it too, or to a Friend as a message of its own in their Conversation. Some are free, the others have to be owned.
_Avoid_: Emoji, sticker, reaction

**Mute**:
What a player does to stop seeing the Emotes of their opponent until the end of the game. The opponent is never told.
_Avoid_: Block (it lasts, and covers more), silence

**Lobby**:
A room where up to two players pick decks and options before starting an unranked game, optionally watched by spectators; owned by the player who created it. Anyone who joins once the game is started is a Spectator.
_Avoid_: Room, custom game

**Lobby Chat**:
The messages the people in a Lobby, players and spectators alike, write to each other. Only they can read it, it keeps the most recent messages, and it is gone with the Lobby.
_Avoid_: Conversation (between two players), room chat

**Private Lobby**:
A Lobby that is not listed and cannot be joined; its players are seated when it is created, as when a Friendly Challenge is accepted.
_Avoid_: Hidden lobby, invite-only lobby

**Spectator**:
A player watching a live game they are not playing. A Lobby's spectators can watch its game, and so can a Friend of a player, unless a player who is their Friend turned off spectating by Friends in their settings. No one else can spectate. Spectators see the game from one player's side, unless the Lobby's options reveal both hands to them.
_Avoid_: Viewer, observer, watcher

**Profile**:
A player's public page, reached by their slug: username, MMR, and stats over every finished game of any type (games played, wins, win rate, most played Deck Faction); any player can see it.
_Avoid_: Account page, player card

**Match History**:
A player's finished games, most recent first, each with its Game Result, the Deck Faction both players brought, the game type and the MMR change; only the player and their Friends can see it.
_Avoid_: Game log

**Replay**:
The recording of a finished matchmaking or Lobby game, kept when the game ends, that plays the game back with every card revealed. Anyone with its link can watch it, even without an account. Friendly Challenges have no Replay.
_Avoid_: Recording, VOD

**AI Match**:
A game between two AIs, played in full before it is shown, then watched with the controls of a Replay. It is not kept, has no link, and does not count in anyone's Profile or Match History.
_Avoid_: Simulation, bot game

### Contests

**Contest**:
An event where players design a minion, then vote for the best ones; the winner's card is added to the game. It is submitting (players submit and change their card), then judging (they vote), then finished.
_Avoid_: Tournament, competition

**Submission**:
The one card a player has in a Contest, seen by everyone as soon as it is submitted. It only shows what the card would be: it can't be played.
_Avoid_: Entry, custom card

**Contest Vote**:
One of the 3 votes a player gives to 3 different Submissions, never their own; secret until the Contest is finished.
_Avoid_: Like, rating

### Onboarding

**Mission**:
A scripted tutorial game against Kaleos that teaches one part of the rules; the five Missions are played in order.
_Avoid_: Tutorial level, lesson

**Onboarding**:
The five Missions every new account must complete, by winning or skipping each one, before using the rest of the game.
_Avoid_: First-time experience, FTUE
