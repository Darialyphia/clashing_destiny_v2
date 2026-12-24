# Rulings

How rules questions are resolved. Where this file and `docs/RULEBOOK.md` disagree, this file wins (the rulebook is being rewritten).

## Resources

See [ADR 0001](adr/0001-hand-based-mana.md) for why mana works this way.

- **Opening hand.** Each player starts with 5 cards and may mulligan up to 3 of them.
- **Draw.** At the start of every turn, including the first, each player draws until they have 5 cards in hand. A player who already has 5 or more draws nothing. The hand is still capped at 10.
- **Setting mana.** Right before the main phase, after the draw and every start-of-turn effect, each player's mana is set to the total Supply of the cards in their hand. Cards added to the hand by start-of-turn effects count.
- **Mana is a snapshot.** Cards entering or leaving the hand later in the turn do not change mana. Playing a card does not remove its Supply from the mana already set.
- **No mana cap.** Effects that give mana during the turn are not limited by the mana set at the start of the turn.
- **End of turn.** Unspent mana is lost.
- **Supply floor.** A card's Supply never goes below 0, whatever modifiers apply.
- **First player.** There is no compensation for the player with initiative on the first turn: both players act in the same turn and alternate actions.

## Reserve

- **Reserving.** To reserve a card is to put it face down in your Reserve, whether it is drawn or generated. A card drawn into the Reserve does not go through the hand first.
- **Joining the hand.** At the start of the next turn, after the draw up to 5 and before mana is set, every card in the Reserve is added to the hand. These cards count for that turn's mana, so reserving is delayed ramp. They are not drawn cards.
- **Hand cap.** Reserve cards that would take the hand above 10 are banished instead.
- **Visibility.** The opponent sees how many cards are in your Reserve, but not what they are.
- **Effects.** Cards may interact with a Reserve. A card in the Reserve is not in the hand, so effects on the hand (such as Soul Arbiter's Channel) don't apply to it.
- **Off-faction.** A reserved Off-faction card has 1 less Supply once it is in the hand, like any other.

## Deckbuilding and factions

- **Off-faction cards.** A deck has one Deck Faction but may include cards from any faction. The usual size and copy limits still apply.
- **Off-faction penalty.** A card is Off-faction when its faction is neither Neutral nor the Deck Faction of the player who has it, including cards generated into or taken into that player's possession. An Off-faction card has 1 less Supply (minimum 0).
- **No Deck Faction.** When a player has no Deck Faction (missions, tutorial, sandbox, legacy decks), no card is Off-faction.
- **Loyalty X.** The card costs X more while it is Off-faction.
- **Cost checks.** Effects that check a card's cost ("costing 3 or less") read its current cost, including Loyalty and any other cost modifier.

## Keywords

- **Double Attack.** After its first attack each turn, the minion is readied, but it cannot score or use abilities for the rest of the turn, even if another effect readies it again. It can still move and attack. Before attacking, it can score or use abilities as usual.
- **Enhance X.** X is the whole cost, not an extra one. It is not optional: with X mana, the card is played enhanced. This is settled when the card is played, whatever happens to the mana afterwards. Effects making the card cheaper do not lower X; a cost raised above X is paid in full, and Loyalty is added to it. In hand, its cost is X as long as its player has the mana for it.
- **Overwhelm.** It applies to all combat damage the minion deals, attacking or retaliating. A minion that retaliates gains the influence even if the attack destroys it. An exhausted minion does not retaliate (unless it has Vigilant), so it gains nothing when attacked.
- **Regeneration X.** It heals at the start of every turn, so never on the turn it is given. Several of them add up.
- **Stunned.** A Stunned minion cannot move, attack, score or use abilities for the rest of the turn. It is not exhausted: it still retaliates, and effects can still move it. Any damage it actually takes ends it; damage reduced to 0 (Shield, Tough) does not.

## Cards

- **Accumulonimbus.** It counts every card its player plays after it: minions, spells, artifacts and secrets. Its own play does not count, nor do summoned tokens. Each Wind Dervish arrives once the card is resolved, and nothing is summoned while the base is full. Two of them the same turn add up: the second one also triggers the first.
- **Adamantine Claws.** The bonus follows the artifact's durability at all times: it stays when the Claws are equipped to another minion, and goes down if durability is restored. When the equipped minion is attacked, the durability is lost before it retaliates, so it retaliates with 1 more Attack. If that breaks the Claws, it retaliates without any bonus.
- **Beam Shock.** Any damage the minion actually takes ends the stun, but it stays Vulnerable until the end of the turn. A Stunned minion still retaliates.
- **Bellow.** It also stops enemy minions that move or are summoned there later in the turn. It only holds while one of the caster's minions there, other than Structures (such as Eggs), is not exhausted: it stops holding when the last one is exhausted, dies or leaves, and holds again if one is readied. A Stunned minion is not exhausted, so it keeps it up. The effect stays on the battlefield when Locations are swapped.
- **Bloodrage.** Any damage the minion actually takes uses the effect up, even while it is ready; damage reduced to 0 (Shield, Tough) does not. During a combat, the minion is readied once the combat is over, so it can attack, take the retaliation and act again. Two of them on the same minion do not add up.
- **Burden of Knowledge.** The Burn follows the hand of the player who controls the minion at all times, as long as the minion stays on the board: it goes down as they play cards and back up when they draw. With an empty hand, the minion has no Burn from it. It adds up with Burn from other cards, and two of them on the same minion count the hand twice. Cards in the Reserve are not in the hand.
- **Chrysalis Burst.** Each Egg picks its minion at random among all collectable Magmar minions, so the same one can come up twice. Eggs without room in the base are not summoned.
- **Corporeal Cadence.** It can target any minion, enemies included. The minion is readied even if the damage is prevented, as long as it survives. It can move, attack, score or use its abilities again.
- **Crimson Coil.** It counts every move of its player's minions this turn, by themselves or by an effect, whichever player caused it. Swapping two allies is two moves. Minions summoned at a battlefield did not move, and the moves made at the end of the previous turn do not count.
- **Dampening Wave.** It can target any minion. Whenever that minion attacks, all other minions at its battlefield lose 1 influence (minimum 0), allies and the attack's target included, before combat damage. The effect and the loss both last as long as each minion stays on the board, and add up.
- **Deathfire Crescendo.** It is cast again at the same battlefield. That is part of the same spell: it costs nothing, does not pass the initiative again and does not count as another card played. Each time, it hits every minion there, including those summoned by the previous deaths. It stops after 15 times.
- **Diretide Frenzy.** The strikes are not attacks: no On Attack effect, no retaliation, no Overwhelm. The Attacks and targets are set before the first strike, so a minion that dies meanwhile still strikes. Ready minions with no enemy in front of them are exhausted too, and minions that were already exhausted do not strike.
- **Divine Bond.** The two minions must be next to each other when it is cast, in the base or at a battlefield. The bond ends for good as soon as they are not: putting them side by side again does not bring it back. Swapping them with each other keeps it. Losing the Health can destroy a damaged minion. Two bonds on the same minion add up, and each one ends on its own.
- **Divine Spark.** X is counted when the spell resolves: the bonus stays the same afterwards, whatever happens to the Reserve. It cannot be played with an empty Reserve. Several of them add up, each one with its own X.
- **Egg Morph.** The minion is transformed, not destroyed: On Destroyed effects do not trigger, and its damage and the effects on it are lost. The Egg takes its place and belongs to whoever controlled the minion, for good even if that control was temporary. A minion hatching from an Egg is always ready and triggers its On Enter effects like any other hatchling. An Egg with nothing to hatch into cannot be targeted.
- **Entropic Gaze.** A player with no card left in the deck reserves nothing; the other one still does.
- **Equality Constraint.** It affects both players, each one with their own influence. When a player's total is odd, the battlefield where they had the most keeps the extra point. It counts as losing influence on one battlefield and gaining it on the other. Minions can still score afterwards.
- **Flash Reincarnation.** The discount applies to every minion in hand, including those added later, until one is played or the turn ends. The damage is dealt once the minion has entered. Several of them add up on the same minion: 4 less and 4 damage for two.
- **Godhammer.** The Egg goes to the owner of the artifact, in an empty space where the equipped minion is, and hatches into a fresh copy of the destroyed minion at the start of the next turn. Destroying an Egg gives an Egg of the same minion. Nothing is summoned if there is no room there, if the equipped minion kills by retaliating, or if it dies in the same combat. If the retaliation breaks the Godhammer, nothing is summoned either: it is gone before the minion is destroyed.
- **Gotatsu.** It can target allies. The card is drawn even if the damage is prevented.
- **Homeostatic Rebuke.** It can also lower the influence of the player who casts it. Minions can still score there afterwards.
- **Inner Oasis.** The reserved card gets the Supply too. A card keeps it until it is played, so it counts again every turn the card is held in the hand. Several of them add up.
- **Joseki.** The cards put away no longer count in the hand, so their player draws that many more cards next turn. A Fleeting card is safe in the Reserve, and is no longer Fleeting once it is back in the hand.
- **Lasting Judgment.** It looks at the influence when the battlefield is won, not when the spell is cast. The influence is there at the start of the next turn, before the Locations change, and counts for Zeal right away. It belongs to the battlefield: it stays there when Locations are swapped. Two of them on the same battlefield add up, each up to 3.
- **Lodestar.** It moves its owner's minions at both battlefields. When there is not enough room in the base, some of them stay where they are.
- **Magnetize.** With less than 2 influence there, all of it moves. It counts as losing influence on one battlefield and gaining it on the other.
- **Mana Burn.** It triggers after the influence is gained. It does not trigger on an opponent with no mana left. Shield and Tough reduce the damage, not the mana lost.
- **Mind Steal.** It triggers on any minion, spell, artifact or secret the opponent plays, wherever it is played, once that card has resolved. Locations coming into play, summoned tokens and hatching Eggs are not played cards. The copy is a fresh one, and has 1 less Supply if it is Off-faction. It does not trigger while its owner's hand is full.
- **Mirage Dancer.** The copy is a fresh one: it is ready and does not keep damage or effects from the original. It can attack, but does not summon a copy of its own. Nothing is summoned if the other battlefield is full, or if Mirage Dancer is in the base when the effect resolves.
- **Natural Selection.** It looks at both players' minions at the battlefield. When several are tied for the lowest Attack, the player who cast it picks one of them.
- **Nether Summoning.** Costs are current ones, read before the ally is destroyed for that ally, and after for the summoned minion. The destroyed minion itself cannot be summoned. The summoned minion is ready, and its On Enter effects do not trigger. If something else took the place meanwhile, nothing is summoned.
- **Obsidian Woods.** Each player's first minion moving there each turn is exhausted. A minion that is already exhausted does not use the effect up, and minions summoned there did not move.
- **Predation.** It is a normal attack: On Attack effects, retaliation and Overwhelm apply, other secrets can trigger on it, and the attacker is exhausted. It does not use up its owner's action: the initiative goes on as if the enemy had only moved. It does not trigger without a ready ally there able to attack the enemy (Stunned, Structure, Stealth...), nor when the enemy moves during another attack or while a minion is scoring. Minions summoned there did not move.
- **Rage Reactor.** It damages both players' minions. A minion whose damage is reduced to 0 (Shield, Tough) gives no mana. Eggs that survive do. The mana is gained once all the damage is dealt, so a minion destroyed by an effect this damage triggers gives none.
- **Rasha's Curse.** It lasts as long as the minion stays on the board. The Wind Dervish belongs to the player who cast the curse, is ready, and arrives once the combat or the scoring is over. Nothing is summoned if there is a minion in front of it, if it died or left the battlefield, or if it has joined the player who cursed it. Retaliating is not attacking. Several curses on the same minion do not add up.
- **Shadow Blossom.** It can target any minion, allies included, and the same one several times. Each target is chosen once the previous damage is dealt, and the player can stop after any of them. Each hit is separate: Tough and Vulnerable apply to every one of them, and a Shield only stops one.
- **Shadow Nova.** The influence is lost before the damage is dealt, even with no enemy there. Minions can still score there afterwards.
- **Skywing.** It moves up to 5 times in total. The first move is mandatory if another ally can move; each repeat is optional and can pick any other ally, including one it already moved. Minions can go from one battlefield to the other.
- **Soul Arbiter.** "Channel: cards in the opponent's hand cost 1 more." It applies to the cards in the opponent's hand when Channel triggers at end of turn, not to cards drawn later. The increase lasts until each card is played, even if Soul Arbiter dies, and stacks every turn Soul Arbiter channels.
- **Spiral Technique.** Its Overwhelm works with the spell's damage, although it is not combat damage. The excess is the damage the minion would have taken beyond its remaining Health, so Tough lowers it and Vulnerable raises it. Nothing is gained if the minion survives, Shield included.
- **Substitution.** A Stunned minion and a Structure are ready as long as they are not exhausted, so they can be exhausted for it. The readied minion can move, attack and score again.
- **Sunstrike.** It reads the influence when it resolves, and does not spend it.
- **Tremor.** It affects both players' minions. Each one goes to its own player's base; when there is not enough room, the leftmost ones move and the others stay where they are. For the rest of the turn, any minion moving to that battlefield takes 2 damage as it arrives, before it can act there, whoever owns it and whether it moves by itself or because of an effect. Minions summoned there did not move and take no damage. The effect belongs to the battlefield: it stays there when Locations are swapped. Two Tremors on the same battlefield add up.
- **Trinity Oath.** With fewer cards left in the deck than allies there, it draws or reserves what is left. It does not draw past a full hand, but the Reserve has no limit.
- **Twilight Reiki.** It recalls both players' minions, each one to its owner's hand. When a hand has no room for all of them, the ones left over stay at the battlefield.
- **Vaath's Brutality.** The influence follows every change of the minion's Attack until the end of the turn, and goes down if its Attack is lower. Influence already scored does not change. The minion can be destroyed by the damage.
- **Void Steal.** The minions facing each other are the ones there when the spell resolves: moving afterwards changes nothing, and minions arriving later are not affected. It changes the influence the minions score with, not the influence already scored. Nothing is stolen from a minion with 0 influence. Exhausted minions are affected too.
- **Whistling Woods.** Each player's first attacker there each turn goes back to their own base. An attacker that dies, cannot move or has no room in its base does not use the effect up.
