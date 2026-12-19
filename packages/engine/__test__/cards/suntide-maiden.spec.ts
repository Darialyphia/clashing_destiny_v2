import { afterEach, describe, expect, it } from 'vitest';
import { CARD_LOCATIONS } from '../../src/card/card.enums';
import type { MinionCard } from '../../src/card/entities/minion.entity';
import { GAME_PHASES } from '../../src/game/game.enums';
import { AbilityDamage } from '../../src/utils/damage';
import { deckOf, makeTestMinion } from '../helpers/test-cards';
import { TEST_PLAYER_IDS, TestSession, type TestPlayerId } from '../helpers/test-session';

const p1 = TEST_PLAYER_IDS.player1;
const LEFT = CARD_LOCATIONS.LEFT_BATTLEFIELD;
const RIGHT = CARD_LOCATIONS.RIGHT_BATTLEFIELD;
const ZEAL = 4;

const filler = makeTestMinion({ id: 'test-filler', manaSupply: 2, maxHp: 10 });

const isMainPhase = (snapshot: any) =>
  snapshot.kind === 'state' && snapshot.state.phase.state === GAME_PHASES.MAIN;

describe('Suntide Maiden', () => {
  const sessions: TestSession[] = [];

  afterEach(() => {
    for (const session of sessions.splice(0)) session.shutdown();
  });

  const start = async () => {
    const session = await TestSession.builder()
      .withBlueprints(filler)
      .withConfig({ CARDS_MULLIGANED_PER_TURN: 0 })
      .withPlayer1Deck(deckOf(filler.id, 10))
      .withPlayer2Deck(deckOf(filler.id, 10))
      .build();
    sessions.push(session);
    await session.waitForSnapshot(isMainPhase);
    const maiden = await session.addMinionToBoard(p1, 'suntide-maiden', LEFT, 0);
    return { session, maiden, left: session.player1.boardSide.leftBattlefield };
  };

  const startNextTurn = async (session: TestSession) => {
    const turn = session.game.turnSystem.elapsedTurns;
    while (session.game.turnSystem.elapsedTurns === turn) {
      await session.pass(session.game.turnSystem.initiativePlayer.id as TestPlayerId);
    }
  };

  const score = async (session: TestSession, minion: MinionCard) => {
    const { initiativePlayer } = session.game.turnSystem;
    if (initiativePlayer.id !== p1) {
      await session.pass(initiativePlayer.id as TestPlayerId);
    }
    await session.dispatch({
      type: 'score',
      payload: { playerId: p1, minionId: minion.id }
    });
  };

  it('has and scores 1 more influence once an ally brings Zeal, until the turn ends', async () => {
    const { session, maiden, left } = await start();
    const ally = await session.addMinionToBoard(p1, 'windblade-adept', LEFT, 1);
    const base = maiden.commandment;

    // Zeal has to come back after it was lost with the turn
    for (let turn = 0; turn < 2; turn++) {
      await left.gainScore(ZEAL - ally.commandment);
      expect(maiden.commandment).toBe(base);

      await score(session, ally);
      expect(maiden.commandment).toBe(base + 1);

      await score(session, maiden);
      expect(left.commandmentScore).toBe(ZEAL + base + 1);

      await startNextTurn(session);
      expect(maiden.commandment).toBe(base);
    }
  });

  it('heals herself and her allies here at the end of the turn with Zeal', async () => {
    const { session, maiden, left } = await start();
    const here = await session.addMinionToBoard(p1, filler.id, LEFT, 1);
    const elsewhere = await session.addMinionToBoard(p1, filler.id, RIGHT, 0);
    const minions = [maiden, here, elsewhere];
    for (const minion of minions) await minion.takeDamage(minion, new AbilityDamage(3));
    const damageTaken = () => minions.map(minion => minion.maxHp - minion.remainingHp);

    await startNextTurn(session);
    expect(damageTaken()).toEqual([3, 3, 3]);

    await left.gainScore(ZEAL);
    await startNextTurn(session);
    expect(damageTaken()).toEqual([1, 1, 3]);
  });
});
