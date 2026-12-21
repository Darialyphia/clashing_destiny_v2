import { afterEach, describe, expect, it, vi } from 'vitest';
import { CARD_LOCATIONS } from '../../src/card/card.enums';
import type { AnyCard } from '../../src/card/entities/card.entity';
import type { MinionCard } from '../../src/card/entities/minion.entity';
import { Game } from '../../src/game/game';
import { GAME_PHASES } from '../../src/game/game.enums';
import { Modifier } from '../../src/modifier/modifier.entity';
import { CardInterceptorModifierMixin } from '../../src/modifier/mixins/interceptor.mixin';
import { deckOf, makeTestMinion } from '../helpers/test-cards';
import { TEST_PLAYER_IDS, TestSession } from '../helpers/test-session';
import { playWithAI, replayGameOptions } from '../helpers/replay-game';

const p1 = TEST_PLAYER_IDS.player1;
const p2 = TEST_PLAYER_IDS.player2;

const minion = makeTestMinion({ id: 'test-minion', manaSupply: 2 });

const isMainPhase = (snapshot: any) =>
  snapshot.kind === 'state' && snapshot.state.phase.state === GAME_PHASES.MAIN;

// the location found by searching every zone of the card's controller
const searchedLocation = (card: AnyCard) =>
  card.player.cardManager.findCard(card.id)?.location;

describe('card location', () => {
  const sessions: TestSession[] = [];
  const games: Game[] = [];

  afterEach(() => {
    for (const session of sessions.splice(0)) session.shutdown();
    for (const game of games.splice(0)) game.shutdown();
  });

  const start = async () => {
    const session = await TestSession.builder()
      .withBlueprints(minion)
      .withConfig({ SHOULD_PAY_MANA: false })
      .withPlayer1Deck(deckOf(minion.id, 20))
      .withPlayer2Deck(deckOf(minion.id, 20))
      .build();
    sessions.push(session);
    await session.waitForSnapshot(isMainPhase);
    return session;
  };

  it('does not search every zone again while the card stays where it is', async () => {
    const session = await start();
    const [card] = session.getCardsInHand(p1);
    expect(card.location).toBe(CARD_LOCATIONS.HAND);
    const search = vi.spyOn(session.player1.cardManager, 'findCard');

    for (let i = 0; i < 5; i++) expect(card.location).toBe(CARD_LOCATIONS.HAND);

    expect(search).not.toHaveBeenCalled();
  });

  it('follows a card in hand when a card before it leaves the hand', async () => {
    const session = await start();
    const [first, second] = session.getCardsInHand(p1);
    expect(second.location).toBe(CARD_LOCATIONS.HAND);

    await first.sendToDiscardPile();

    expect(first.location).toBe(CARD_LOCATIONS.DISCARD_PILE);
    expect(second.location).toBe(CARD_LOCATIONS.HAND);
  });

  it('follows the cards of the deck as cards are drawn from it', async () => {
    const session = await start();
    const deck = [...session.player1.cardManager.mainDeck.cards];
    deck.forEach(card => expect(card.location).toBe(CARD_LOCATIONS.MAIN_DECK));

    const drawn = await session.player1.cardManager.draw(2);

    expect(drawn.length).toBe(2);
    for (const card of deck) {
      expect(card.location).toBe(
        drawn.includes(card) ? CARD_LOCATIONS.HAND : CARD_LOCATIONS.MAIN_DECK
      );
    }
  });

  it('follows a card moved without any event', async () => {
    const session = await start();
    const [card] = session.getCardsInHand(p1);
    expect(card.location).toBe(CARD_LOCATIONS.HAND);

    card.removeFromCurrentLocation();
    expect(card.location).toBeUndefined();

    session.getBoardSpace(p1, CARD_LOCATIONS.BASE, 0).placeCard(card);
    expect(card.location).toBe(CARD_LOCATIONS.BASE);
  });

  it('follows a minion moving between zones of the board', async () => {
    const session = await start();
    const card = await session.addMinionToBoard(p1, minion.id, CARD_LOCATIONS.BASE, 0);
    expect(card.location).toBe(CARD_LOCATIONS.BASE);

    await session.player1.boardSide.moveCard(card.id, CARD_LOCATIONS.LEFT_BATTLEFIELD, 0);

    expect(card.location).toBe(CARD_LOCATIONS.LEFT_BATTLEFIELD);
  });

  it('follows location cards swapped between battlefields, as Rift Walker does', async () => {
    const session = await start();
    const left = session.player1.boardSide.leftBattlefield.locationCard!;
    const right = session.player2.boardSide.rightBattlefield.locationCard!;
    expect(left.location).toBe(CARD_LOCATIONS.LEFT_BATTLEFIELD);
    expect(right.location).toBe(CARD_LOCATIONS.RIGHT_BATTLEFIELD);

    left.removeFromCurrentLocation();
    right.removeFromCurrentLocation();
    left.player.boardSide.rightBattlefield.locationCard = left;
    right.player.boardSide.leftBattlefield.locationCard = right;

    expect(left.location).toBe(CARD_LOCATIONS.RIGHT_BATTLEFIELD);
    expect(right.location).toBe(CARD_LOCATIONS.LEFT_BATTLEFIELD);
  });

  it('is looked up in the zones of its current controller', async () => {
    const session = await start();
    const card = await session.addMinionToBoard(p2, minion.id, CARD_LOCATIONS.BASE, 0);
    expect(card.location).toBe(CARD_LOCATIONS.BASE);

    // taken under control onto a battlefield of player 1, as Dominate Will does
    card.removeFromCurrentLocation();
    const control = new Modifier<MinionCard>('test-control', session.game, card, {
      mixins: [
        new CardInterceptorModifierMixin(session.game, {
          key: 'player',
          interceptor: () => session.player1
        })
      ]
    });
    await card.modifiers.add(control);
    session.getBoardSpace(p1, CARD_LOCATIONS.LEFT_BATTLEFIELD, 0).placeCard(card);
    expect(card.location).toBe(CARD_LOCATIONS.LEFT_BATTLEFIELD);

    // back to player 2, still in the zones of player 1: in none of the zones of its controller
    await card.modifiers.remove(control);
    expect(card.player.equals(session.player2)).toBe(true);
    expect(card.location).toBeUndefined();
  });

  it('matches a search of every zone after every event of a played game', async () => {
    const game = new Game(replayGameOptions());
    games.push(game);
    const mismatches = new Set<string>();
    let checks = 0;
    // reading the location at every event also fills the cache that later reads rely on
    game.on('*', () => {
      for (const card of game.cardSystem.cards) {
        checks++;
        const location = card.location;
        const expected = searchedLocation(card);
        if (location !== expected) {
          mismatches.add(`${card.blueprintId} (${card.id}): ${location} instead of ${expected}`);
        }
      }
    });

    await game.initialize();
    await playWithAI(game, 80);

    expect(game.turnSystem.elapsedTurns).toBeGreaterThanOrEqual(1);
    expect(checks).toBeGreaterThan(0);
    expect([...mismatches]).toEqual([]);
  });
});
