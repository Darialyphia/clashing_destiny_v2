# Hand-based mana

Players no longer supply cards into a supply zone during their turn. Instead, after drawing up to 5 cards at the start of the turn, a player's mana is set once to the total Supply of the cards in their hand. We chose this to cut a round of interaction from every turn (faster alternating play), and to make a low Supply a cost the player always pays: with supplying, a card's own Supply was irrelevant whenever it was played rather than supplied.

## Considered Options

- **Keep supplying** (pick cards from hand to put in a supply zone each turn; they return next turn). Rejected: an extra decision step each turn, and Supply only mattered for the cards you chose to supply.
- **Lower the Supply baseline to 1 and keep costs**. Rejected in favour of keeping a baseline of 2 and rescaling mana costs upward: a baseline of 2 leaves room both for a 1-Supply tax on strong cards and for deliberately weak 3-Supply cards.

## Consequences

- With a baseline Supply of 2, a hand of 5 yields about 10 mana, so card costs are rescaled (average around 4) to keep roughly 2.5 cards played per turn.
- Starting a turn with more than 5 cards yields more mana, so card draw doubles as ramp, and cards costing more than 10 are possible.
- Mana is a snapshot: cards entering or leaving the hand during the turn do not change it, and mana gained during the turn is not capped.
