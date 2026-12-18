import { afterEach, describe, expect, it } from 'vitest';
import { CARD_LOCATIONS } from '../../src/card/card.enums';
import { GAME_PHASES } from '../../src/game/game.enums';
import { BurnModifier } from '../../src/modifier/modifiers/burn.modifier';
import { deckOf, makeTestMinion } from '../helpers/test-cards';
import { TEST_PLAYER_IDS, TestSession } from '../helpers/test-session';

const p2 = TEST_PLAYER_IDS.player2;
const LEFT = CARD_LOCATIONS.LEFT_BATTLEFIELD;

const filler = makeTestMinion({ id: 'test-filler', manaSupply: 2 });
const dummy = makeTestMinion({ id: 'test-dummy', manaSupply: 1, maxHp: 20 });

const isMainPhase = (snapshot: any) =>
  snapshot.kind === 'state' && snapshot.state.phase.state === GAME_PHASES.MAIN;

describe('Burn', () => {
  const sessions: TestSession[] = [];

  afterEach(() => {
    for (const session of sessions.splice(0)) session.shutdown();
  });

  const start = async () => {
    const session = await TestSession.builder()
      .withBlueprints(filler, dummy)
      .withConfig({ SHOULD_PAY_MANA: false, CARDS_MULLIGANED_PER_TURN: 0 })
      .withPlayer1Deck(deckOf(filler.id, 10))
      .withPlayer2Deck(deckOf(filler.id, 10))
      .build();
    sessions.push(session);
    await session.waitForSnapshot(isMainPhase);
    return session;
  };

  const startNextTurn = async (session: TestSession) => {
    const turn = session.game.turnSystem.elapsedTurns;
    while (session.game.turnSystem.elapsedTurns === turn) {
      await session.dispatch({
        type: 'pass',
        payload: { playerId: session.game.turnSystem.initiativePlayer.id }
      });
    }
  };

  it.each([
    ['a spell', 'blindscorch'],
    ['a minion', 'pyromancer']
  ])('deals X damage when it comes from %s', async (_label, sourceId) => {
    const session = await start();
    const source = await session.player1.generateCard(sourceId);
    const target = await session.addMinionToBoard(p2, dummy.id, LEFT, 0);
    await target.modifiers.add(new BurnModifier(session.game, source, { stacks: 2 }));
    await target.modifiers.add(new BurnModifier(session.game, source, { stacks: 1 }));

    await startNextTurn(session);

    expect(target.remainingHp).toBe(target.maxHp - 3);
  });
});
