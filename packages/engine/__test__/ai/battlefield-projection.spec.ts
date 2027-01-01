import { afterEach, describe, expect, it } from 'vitest';
import { AISystem } from '../../src/ai/ai.system';
import { AIMoveEvaluator } from '../../src/ai/ai-move-evaluator';
import { CARD_LOCATIONS } from '../../src/card/card.enums';
import type { MinionCard } from '../../src/card/entities/minion.entity';
import type { SecretCard } from '../../src/card/entities/secret.entity';
import { GAME_PHASES } from '../../src/game/game.enums';
import { AbilityDamage } from '../../src/utils/damage';
import { deckOf, makeTestMinion } from '../helpers/test-cards';
import { TEST_PLAYER_IDS, TestSession } from '../helpers/test-session';

const p1 = TEST_PLAYER_IDS.player1;
const p2 = TEST_PLAYER_IDS.player2;
const LEFT = CARD_LOCATIONS.LEFT_BATTLEFIELD;

const filler = makeTestMinion({ id: 'test-filler', manaSupply: 2 });

const isMainPhase = (snapshot: any) =>
  snapshot.kind === 'state' && snapshot.state.phase.state === GAME_PHASES.MAIN;

describe('AI: battlefield projection', () => {
  const sessions: TestSession[] = [];

  afterEach(() => {
    for (const session of sessions.splice(0)) session.shutdown();
  });

  // the location is put in player 1's Location deck: it ends up on one of the battlefields
  const start = async (locationId?: string) => {
    const session = await TestSession.builder()
      .withBlueprints(filler)
      .withConfig({ SHOULD_PAY_MANA: false })
      .withPlayer1Deck([
        ...deckOf(filler.id, 10),
        ...(locationId ? deckOf(locationId, 4) : [])
      ])
      .withPlayer2Deck(deckOf(filler.id, 10))
      .build();
    sessions.push(session);
    await session.waitForSnapshot(isMainPhase);
    return session;
  };

  // leaves player 2 no card to play: the choice is between moving and passing
  const emptyHand = (session: TestSession) => {
    for (const card of [...session.player2.cardManager.hand]) {
      session.player2.cardManager.discard(card);
    }
  };

  it('moves to a lost battlefield to score a draw there rather than end the turn', async () => {
    const session = await start();

    // player 1 leads 4 to 2 on the left with minions that cannot score anymore
    for (const [blueprintId, index] of [
      ['ironcliffe-guardian', 0],
      ['silverguard-knight', 1]
    ] as const) {
      const minion = (await session.addMinionToBoard(
        p1,
        blueprintId,
        LEFT,
        index
      )) as MinionCard;
      await minion.exhaust();
    }
    session.player1.boardSide.leftBattlefield.setScore(4);
    session.player2.boardSide.leftBattlefield.setScore(2);
    // player 2 has the right won: ending the turn now splits the victory points
    session.player2.boardSide.rightBattlefield.setScore(3);
    emptyHand(session);
    // 2 commandment: scoring on the left makes it a draw
    const songweaver = (await session.addMinionToBoard(
      p2,
      'songweaver',
      'base',
      0
    )) as MinionCard;

    if (!session.player1.hasInitiative) await session.pass(p2);
    await session.pass(p1);
    expect(session.game.turnSystem.willPassEndTurn).toBe(true);

    const bestMove = new AISystem(session.game, p2).getBestMove();
    expect(bestMove?.input).toMatchObject({
      type: 'move',
      payload: { cardId: songweaver.id, zone: LEFT }
    });
  });

  it('does not count a minion in base as scoring on both battlefields', async () => {
    const session = await start();
    // 6 commandment in player 1's base: enough to outscore player 2 on one battlefield, not on both
    await session.addMinionToBoard(p1, 'windblade-adept', 'base', 0);
    await session.addMinionToBoard(p1, 'primus-fist', 'base', 1);
    await session.addMinionToBoard(p1, 'solarius', 'base', 2);
    const ais = [
      await session.addMinionToBoard(p2, 'dancing-blades', 'base', 0),
      await session.addMinionToBoard(p2, 'gorehorn', 'base', 1)
    ];
    emptyHand(session);
    if (!session.player2.hasInitiative) await session.pass(p1);

    const bestMove = new AISystem(session.game, p2).getBestMove();
    expect(bestMove?.input.type).toBe('move');
    expect(ais.map(minion => minion.id)).toContain(
      (bestMove?.input.payload as { cardId: string }).cardId
    );
  });

  it('scoring with a minion that has no commandment there is worth nothing, attacking is', async () => {
    // Forgotten Marsh: minions there have -2 commandment
    const session = await start('austerity');
    const zone =
      session.player1.boardSide.leftBattlefield.locationCard?.blueprintId ===
        'austerity' ||
      session.player2.boardSide.leftBattlefield.locationCard?.blueprintId === 'austerity'
        ? LEFT
        : CARD_LOCATIONS.RIGHT_BATTLEFIELD;
    const battlefieldOf = (playerId: typeof p1 | typeof p2) =>
      zone === LEFT
        ? session.getPlayer(playerId).boardSide.leftBattlefield
        : session.getPlayer(playerId).boardSide.rightBattlefield;

    // player 1 is the AI: it has the initiative without player 2 passing, so passing does not end the turn
    const gorehorn = (await session.addMinionToBoard(
      p1,
      'gorehorn',
      zone,
      0
    )) as MinionCard;
    // 3 atk with the Sword's aura, 3 hp left, both exhausted: Gorehorn destroys it without retaliation
    const defender = (await session.addMinionToBoard(
      p2,
      'sworn-defender',
      zone,
      0
    )) as MinionCard;
    const sword = (await session.addMinionToBoard(
      p2,
      'sword-of-akrane',
      zone,
      1
    )) as MinionCard;
    await defender.exhaust();
    await sword.exhaust();
    await defender.takeDamage(defender, new AbilityDamage(2));
    const lastStand = await session.addCardToHand<SecretCard>(p2, 'last-stand');
    await lastStand.playImmediatelyAt(battlefieldOf(p2), {
      cards: [],
      spaces: [],
      effect: null
    });
    battlefieldOf(p1).setScore(1);
    // a minion in hand the AI could still score with: scoring with Gorehorn is not to its credit
    for (const card of [...session.player1.cardManager.hand]) {
      session.player1.cardManager.discard(card);
    }
    await session.addCardToHand(p1, 'windblade-adept');
    expect(gorehorn.commandment).toBe(0);

    const moves = new AIMoveEvaluator(session.game, p1).getPossibleMoves();
    const scoreOf = (type: string) => moves.find(move => move.input.type === type)!.score;
    expect(scoreOf('score')).toBeLessThanOrEqual(0);
    expect(scoreOf('declareAttack')).toBeGreaterThan(0);
  });
});
