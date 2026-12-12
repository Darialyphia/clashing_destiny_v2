import { afterEach, describe, expect, it } from 'vitest';
import { GAME_PHASES } from '../../src/game/game.enums';
import { GAME_EVENTS } from '../../src/game/game.events';
import { SimpleSupplyModifier } from '../../src/modifier/modifiers/simple-supply-modifier';
import { TEST_PLAYER_IDS, TestSession } from '../helpers/test-session';
import { deckOf, makeTestMinion } from '../helpers/test-cards';

const supply3 = makeTestMinion({ id: 'test-supply-3', manaSupply: 3, manaCost: 2 });

const isMainPhase = (snapshot: any) =>
  snapshot.kind === 'state' && snapshot.state.phase.state === GAME_PHASES.MAIN;

describe('Hand-based mana', () => {
  const sessions: TestSession[] = [];

  afterEach(() => {
    for (const session of sessions.splice(0)) session.shutdown();
  });

  const standardGame = () =>
    TestSession.builder()
      .withBlueprints(supply3)
      .withPlayer1Deck(deckOf(supply3.id, 10))
      .withPlayer2Deck(deckOf(supply3.id, 10));

  const start = async (builder = standardGame()) => {
    const session = await builder.build();
    sessions.push(session);
    await session.waitForSnapshot(isMainPhase);
    return session;
  };

  it('draws up to 5 cards and sets mana to the total Supply of the hand when the main phase begins', async () => {
    const session = await start();

    expect(session.getCardsInHand(TEST_PLAYER_IDS.player1)).toHaveLength(5);
    expect(session.player1.mana).toBe(15);
  });

  it('keeps mana unchanged when the hand changes during the turn, except for costs paid', async () => {
    const session = await start();
    const p1 = TEST_PLAYER_IDS.player1;

    await session.addCardToHand(p1, supply3.id);
    expect(session.player1.mana).toBe(15);

    const [cardToPlay] = session.getCardsInHand(p1);
    // the game pauses for the summon position, so the play resolves only after it is selected
    const playing = session.declarePlay(p1, cardToPlay.id);
    await session.waitForSnapshot(
      snapshot =>
        snapshot.kind === 'state' && snapshot.state.phase.state === GAME_PHASES.PLAY_CARD
    );
    // summon selection completes on the first space, no commit needed
    await session.dispatch({
      type: 'selectSpaceOnBoard',
      payload: { playerId: p1, id: session.getBoardSpace(p1, 'base', 0).id }
    });
    await playing;

    expect(session.getCardsInPlay(p1)).toContain(cardToPlay);
    expect(session.player1.mana).toBe(13);
  });

  const playToNextTurn = async (session: TestSession) => {
    await session.pass(TEST_PLAYER_IDS.player1);
    await session.pass(TEST_PLAYER_IDS.player2);
    await session.waitForSnapshot(
      snapshot => isMainPhase(snapshot) && session.game.turnSystem.elapsedTurns === 1
    );
  };

  it('refills the hand to 5 at the next turn and replaces unspent mana', async () => {
    const session = await start();
    const p1 = TEST_PLAYER_IDS.player1;
    await session.player1.spendMana(4);
    await session.getCardsInHand(p1)[0].removeFromCurrentLocation();

    await playToNextTurn(session);

    expect(session.getCardsInHand(p1)).toHaveLength(5);
    expect(session.player1.mana).toBe(15);
  });

  it('draws nothing when the hand already has more than 5 cards, and counts every card for mana', async () => {
    const session = await start();
    const p1 = TEST_PLAYER_IDS.player1;
    await session.addCardToHand(p1, supply3.id);

    await playToNextTurn(session);

    expect(session.getCardsInHand(p1)).toHaveLength(6);
    expect(session.player1.mana).toBe(18);
  });

  it('never counts a card for less than 0 Supply', async () => {
    const session = await start();
    const p1 = TEST_PLAYER_IDS.player1;
    const [taxedCard] = session.getCardsInHand(p1);
    await taxedCard.modifiers.add(
      new SimpleSupplyModifier('test-supply-tax', session.game, taxedCard, { amount: -5 })
    );

    expect(taxedCard.manaSupply).toBe(0);

    await playToNextTurn(session);

    expect(session.player1.mana).toBe(12);
  });

  it('announces the mana set for each player, so the client can show the hand supplying it', async () => {
    const session = await start();
    const announced: Array<{ player: string; amount: number; mana: number }> = [];
    session.game.on(GAME_EVENTS.PLAYER_AFTER_SET_MANA, event => {
      announced.push({
        ...event.serialize(),
        mana: event.data.player.mana
      });
    });

    await playToNextTurn(session);

    expect(announced).toEqual([
      { player: TEST_PLAYER_IDS.player1, amount: 15, mana: 15 },
      { player: TEST_PLAYER_IDS.player2, amount: 15, mana: 15 }
    ]);
  });

  it('lets effects give mana beyond the amount set at the start of the turn', async () => {
    const session = await start();

    await session.player1.gainMana(2);

    expect(session.player1.mana).toBe(17);
  });
});
