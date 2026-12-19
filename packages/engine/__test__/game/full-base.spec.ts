import { afterEach, describe, expect, it } from 'vitest';
import { AIMoveEvaluator } from '../../src/ai/ai-move-evaluator';
import { CARD_LOCATIONS } from '../../src/card/card.enums';
import type { MinionCard } from '../../src/card/entities/minion.entity';
import { GAME_PHASES } from '../../src/game/game.enums';
import { deckOf, makeTestMinion } from '../helpers/test-cards';
import { TEST_PLAYER_IDS, TestSession } from '../helpers/test-session';

const p1 = TEST_PLAYER_IDS.player1;
const BASE = CARD_LOCATIONS.BASE;

const filler = makeTestMinion({ id: 'test-filler', manaSupply: 2, maxHp: 4 });

describe('playing a card with a full base', () => {
  const sessions: TestSession[] = [];

  afterEach(() => {
    for (const session of sessions.splice(0)) session.shutdown();
  });

  const start = async (minionsInBase: number) => {
    const session = await TestSession.builder()
      .withBlueprints(filler)
      .withConfig({ SHOULD_PAY_MANA: false })
      .withPlayer1Deck(deckOf(filler.id, 10))
      .withPlayer2Deck(deckOf(filler.id, 10))
      .build();
    sessions.push(session);
    await session.waitForSnapshot(
      snapshot =>
        snapshot.kind === 'state' && snapshot.state.phase.state === GAME_PHASES.MAIN
    );
    for (let index = 0; index < minionsInBase; index++) {
      await session.addMinionToBoard(p1, filler.id, BASE, index);
    }
    return session;
  };

  it.each([
    ['a minion', filler.id],
    ['an artifact', 'ember-censer']
  ])('cannot play %s', async (_, blueprintId) => {
    const session = await start(6);
    const card = await session.addCardToHand(p1, blueprintId);

    expect(card.canPlay()).toBe(false);
    expect(card.unplayableReason).toBe('You have no empty slot for this card.');
    const aiPlays = new AIMoveEvaluator(session.game, p1)
      .getPossibleMoves()
      .filter(move => move.input.type === 'declarePlayCard');
    expect(aiPlays).toEqual([]);
  });

  it('can play a minion in the last empty slot', async () => {
    const session = await start(5);
    const card = await session.addCardToHand(p1, filler.id);

    expect(card.canPlay()).toBe(true);
  });

  it('can still play an Airdrop minion at a battlefield', async () => {
    const session = await start(6);
    const card = await session.addCardToHand(p1, filler.id);
    await (card as MinionCard).addInterceptor('canBePlayedAtBattlefield', () => true);

    expect(card.canPlay()).toBe(true);
  });
});
