import { defaultConfig as config } from '../../config';
import { describeDeck, describeKeywords, describeMentionedCards } from './card-text';
import type { MatchDeck } from './decks';
import type { Decision } from './decision';
import type { GameView } from './game-view';

// written from the engine: docs/RULEBOOK.md and the tutorial describe older versions of the game
export const RULES = `
# Goal
Two players fight over two battlefields, left and right, to earn Victory Points (VP).
At the end of each turn, on each battlefield, the player with the most influence gains 1 VP. A tie gives nothing. So at most 2 VP are awarded per turn, however large the lead.
The first player to have ${config.VICTORY_POINTS_TO_WIN} VP at the end of a turn wins. At the end of turn ${config.MAX_TURNS}, the player with the most VP wins. There is no hero and no life total: killing minions only matters because it changes who wins battlefields.

# Influence
Influence is a total kept by each player on each battlefield. It starts at 0 every turn and is lost at the end of the turn.
A minion adds its influence stat to your total on its battlefield when it takes the Score action. Having a minion on a battlefield gives nothing by itself.
Influence already added stays for the turn even if the minion then dies, moves or is exhausted. Some card effects add influence without a Score action.

# Board
Each player has a base (${config.BASE_SLOTS} slots) and ${config.BATTLEFIELD_SLOTS} slots on each battlefield. "Here" on a card means the battlefield where that card is.
The minion "in front of" another is in the slot with the same number on the enemy side of the same battlefield. "Adjacent" means the slot just before or after, on the same side of the same zone.
Minions and artifacts are played into your base. Minions in a base cannot attack, be attacked or score.

# Stats
Minion stats are always written influence/attack/health. "+1/+0/+2" means +1 influence and +2 health. Damage stays on a minion from turn to turn. A minion at 0 health is destroyed.

# Turn
1. All minions become ready. Influence is reset to 0. The Locations rotate: the one on the right battlefield leaves, the one on the left moves to the right, a new one arrives on the left. A Location affects both players.
2. Each player may put up to ${config.CARDS_MULLIGANED_PER_TURN} cards from their hand on the bottom of their deck. On the first turn only, this is instead a mulligan of up to ${config.START_OF_GAME_MULLIGANED_CARDS} cards of the starting hand, replaced by new ones.
3. Each player draws until they have ${config.CARDS_DRAWN_PER_TURN} cards. A player who already has that many draws nothing, so unplayed cards mean fewer new cards.
4. Cards in your Reserve are added to your hand, on top of those ${config.CARDS_DRAWN_PER_TURN}.
5. Your mana becomes the sum of the supply of all the cards in your hand. It is set once: cards drawn or played later in the turn do not change it, apart from paying their cost. Unspent mana is lost at the end of the turn.
6. Players alternate actions until both pass in a row.
7. VP are awarded, then the next turn starts.
The player who acts first alternates every turn.

# Actions
The player with the initiative does one action, then the initiative goes to the opponent, who does one action, and so on. "Instant" actions keep the initiative. The actions are:
- Play a card from your hand by paying its cost. Minions are ready as soon as they are played, so they can move later in the same turn.
- Move a ready minion between your base and a battlefield. It does not exhaust it, but a minion can only move once per turn. A minion cannot go from one battlefield to the other, except with Flanking.
- Attack with a ready minion on a battlefield an enemy minion on the same battlefield, in any slot. This exhausts the attacker.
- Score with a ready minion on a battlefield. This exhausts it.
- Use the ability of a card in play.
- Pass. Passing is not final: if the opponent then does an action, you get the initiative back. The turn ends when both players pass one after the other.
So a minion usually needs three of your actions to score on the turn it is played: play it, move it, score with it. The opponent acts between each of them.
An exhausted minion cannot move, attack or score until the next turn, unless an effect readies it. An effect that readies a minion also lets it move again. A minion can either attack or score in a turn, not both.

# Combat
The attacker and the defender deal damage equal to their attack to each other at the same time. The defender only strikes back (retaliates) if it is ready. Retaliating does not exhaust it. An exhausted minion is safe to attack, as it does not strike back, except if it has Vigilant.

# Other card types
- Spells have their effect, then are discarded.
- Artifacts stay in your base and lose durability as their text says.
- Secrets are set face down on one of your battlefields, at most one per battlefield. Setting one costs ${config.SECRET_UPFRONT_COST} mana. The rest of its cost is paid when it triggers: if you do not have that mana left then, it does not trigger.
`.trim();

const INSTRUCTIONS = `
You are an expert player of Duelyst Dominion, a two-player card game, and you are playing a match to win it.

Each message gives you the current state of the game and a numbered list of your legal options. Pick from that list. Playing a card can take several steps: you first pick the card, then where it goes or what it targets.

How to decide:
- Think about the whole turn, not only this action. Work out which battlefields you can win this turn, and what the opponent can still do with their mana, ready minions and hand.
- Compare influence totals carefully: winning a battlefield by 1 is as good as by 10, and influence on a battlefield you cannot win is wasted.
- Before attacking, check whether the target strikes back and what each side loses.
- Do not pass while you can still do something useful, as unspent mana and ready minions are wasted at the end of the turn.

Answer with:
- "reason": one or two short sentences on why this is the best option.
- "choices": the numbers of the options you pick. Exactly one, unless the question says otherwise.
- "plan": what you intend to do next this turn, in one short sentence. It is given back to you at your next decision, and it is your only memory, so write down anything you want to remember.
`.trim();

export const buildSystemPrompt = (deck: MatchDeck, opponentDeck: MatchDeck) => {
  const mentionedCards = describeMentionedCards([deck.copies, opponentDeck.copies]);
  return [
    INSTRUCTIONS,
    `<rules>\n${RULES}\n</rules>`,
    `<keywords>\nA number after a keyword replaces its X.\n${describeKeywords()}\n</keywords>`,
    `<your_deck>\n${describeDeck(deck.copies)}\n</your_deck>`,
    `<opponent_deck>\n${describeDeck(opponentDeck.copies)}\n</opponent_deck>`,
    mentionedCards
      ? `<other_cards>\nCards created by others.\n${mentionedCards}\n</other_cards>`
      : '',
    deck.guide
      ? `<strategy_guide>\nAdvice for your deck. It gives general principles: the state of the game comes first.\n${deck.guide}\n</strategy_guide>`
      : ''
  ]
    .filter(Boolean)
    .join('\n\n');
};

const describeExpectedCount = ({ min, max }: Decision) => {
  if (min === 1 && max === 1) return 'Pick exactly one.';
  if (min === max) return `Pick exactly ${min}.`;
  return `Pick from ${min} to ${max}${min === 0 ? ' ("choices" can be empty)' : ''}.`;
};

export const buildDecisionPrompt = (view: GameView, decision: Decision, plan: string) =>
  [
    `<recent_events>\n${view.describeRecentEvents()}\n</recent_events>`,
    `<state>\n${view.describeState()}\n</state>`,
    `<your_previous_plan>\n${plan || 'none'}\n</your_previous_plan>`,
    `${decision.question} ${describeExpectedCount(decision)}`,
    decision.options.map((option, index) => `${index + 1}. ${option}`).join('\n')
  ].join('\n\n');
