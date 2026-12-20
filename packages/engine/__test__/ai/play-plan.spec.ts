import { afterEach, describe, expect, it } from 'vitest';
import { AIMoveEvaluator } from '../../src/ai/ai-move-evaluator';
import { evaluateCardsGained, evaluatePass } from '../../src/ai/evaluation';
import { defaultAIMinion } from '../../src/ai/hint-personas';
import {
  EXTRA_PLAY_ACTION_COST,
  getBestPlayPlan,
  scorePlays,
  type PlayCandidate
} from '../../src/ai/play-plan';
import type { MinionBlueprint } from '../../src/card/card-blueprint';
import type { AnyCard } from '../../src/card/entities/card.entity';
import { GAME_PHASES } from '../../src/game/game.enums';
import { deckOf, makeTestMinion } from '../helpers/test-cards';
import { TEST_PLAYER_IDS, TestSession } from '../helpers/test-session';

const p1 = TEST_PLAYER_IDS.player1;

// stands for a card that is not a minion: it never needs follow-up actions
const fakeCard = (id: string) => ({ id, kind: 'SPELL' }) as unknown as AnyCard;
const candidate = (id: string, value: number, cost: number): PlayCandidate => ({
  card: fakeCard(id),
  value,
  cost
});

// a vanilla minion scored by the default minion persona
const vanilla = ({
  id,
  manaCost,
  atk,
  maxHp,
  commandment
}: {
  id: string;
  manaCost: number;
  atk: number;
  maxHp: number;
  commandment: number;
}): MinionBlueprint => ({
  ...makeTestMinion({ id, manaSupply: 1, manaCost, maxHp }),
  atk,
  commandment,
  aiHints: defaultAIMinion
});

// stats only: 13 stats for 7 mana
const big = vanilla({ id: 'test-big', manaCost: 7, atk: 5, maxHp: 8, commandment: 0 });
// stats only: 8 stats for 3 mana
const mid = vanilla({ id: 'test-mid', manaCost: 3, atk: 4, maxHp: 4, commandment: 0 });
// few stats, but 2 influence: it can win an empty battlefield this turn
const scout = vanilla({
  id: 'test-scout',
  manaCost: 2,
  atk: 1,
  maxHp: 1,
  commandment: 2
});
// 1 influence: it can win an empty battlefield this turn, but is worth less than the brute
const runner = vanilla({
  id: 'test-runner',
  manaCost: 2,
  atk: 0,
  maxHp: 1,
  commandment: 1
});
// stats only: 14 stats for 5 mana
const brute = vanilla({
  id: 'test-brute',
  manaCost: 5,
  atk: 6,
  maxHp: 8,
  commandment: 0
});
const filler = makeTestMinion({ id: 'test-filler', manaSupply: 2 });

const isMainPhase = (snapshot: any) =>
  snapshot.kind === 'state' && snapshot.state.phase.state === GAME_PHASES.MAIN;

describe('play plan', () => {
  describe('getBestPlayPlan', () => {
    it('prefers two cards worth more together than one expensive card', () => {
      const plan = getBestPlayPlan(
        [candidate('big', 100, 7), candidate('a', 60, 3), candidate('b', 60, 4)],
        7
      );

      expect(plan.cards.map(card => card.id).sort()).toEqual(['a', 'b']);
      expect(plan.value).toBe(120 - EXTRA_PLAY_ACTION_COST);
    });

    it('needs a set to beat one card by more than its extra actions', () => {
      const plan = getBestPlayPlan(
        [candidate('big', 100, 7), candidate('a', 52, 3), candidate('b', 52, 4)],
        7
      );

      expect(plan.cards.map(card => card.id)).toEqual(['big']);
    });

    it('leaves out cards worth nothing', () => {
      const plan = getBestPlayPlan([candidate('a', 50, 1), candidate('b', 0, 1)], 7);

      expect(plan.cards.map(card => card.id)).toEqual(['a']);
    });
  });

  describe('scorePlays', () => {
    it('scores a card left out of the best set below the cards in it', () => {
      const candidates = [
        candidate('big', 100, 7),
        candidate('a', 60, 3),
        candidate('b', 60, 4)
      ];
      const scores = scorePlays(
        undefined as never,
        candidates,
        getBestPlayPlan(candidates, 7)
      );

      expect(scores.get('big')!).toBeLessThan(
        Math.min(scores.get('a')!, scores.get('b')!)
      );
    });
  });

  describe('AIMoveEvaluator', () => {
    const sessions: TestSession[] = [];

    afterEach(() => {
      for (const session of sessions.splice(0)) session.shutdown();
    });

    // player 1 has the initiative: its hand is replaced by the given cards, with the given mana
    const start = async (blueprintIds: string[], mana: number) => {
      const session = await TestSession.builder()
        .withBlueprints(big, mid, scout, runner, brute, filler)
        .withPlayer1Deck(deckOf(filler.id, 10))
        .withPlayer2Deck(deckOf(filler.id, 10))
        .build();
      sessions.push(session);
      await session.waitForSnapshot(isMainPhase);

      const player = session.player1;
      for (const card of [...player.cardManager.hand]) player.cardManager.discard(card);
      for (const blueprintId of blueprintIds)
        await session.addCardToHand(p1, blueprintId);
      if (player.mana > mana) await player.spendMana(player.mana - mana);
      if (player.mana < mana) await player.gainMana(mana - player.mana);
      expect(player.mana).toBe(mana);
      return session;
    };

    const bestPlay = (session: TestSession) => {
      const [best] = new AIMoveEvaluator(session.game, p1).getDescribedPossibleMoves();
      expect(best.input.type).toBe('declarePlayCard');
      return best.description;
    };

    it('plays two cheaper minions rather than an expensive one worth less than both', async () => {
      const session = await start([big.id, mid.id, mid.id], 7);

      expect(bestPlay(session)).toContain(mid.id);
    });

    it('plays a minion that wins a battlefield this turn rather than one with more stats', async () => {
      const session = await start([big.id, scout.id], 7);

      expect(bestPlay(session)).toContain(scout.id);
    });

    it('plays the minion that still has to move and score first, even if worth less', async () => {
      const session = await start([brute.id, runner.id], 7);
      const [bruteCard, runnerCard] = session.player1.cardManager.hand;
      expect(
        runnerCard.blueprint.aiHints.shouldPlay(session.game, runnerCard)
      ).toBeLessThan(bruteCard.blueprint.aiHints.shouldPlay(session.game, bruteCard));

      expect(bestPlay(session)).toContain(runner.id);
    });

    describe('play timing', () => {
      it('plays a minion that gives an On Enter a target before the minion that needs one', async () => {
        // Gloomchaser's Wraithling is something for Arcane Devourer to destroy
        const session = await start(['arcane-devourer', 'gloomchaser'], 10);

        expect(bestPlay(session)).toContain('gloomchaser');
      });

      it('plays a minion whose On Enter buffs its neighbours after the others', async () => {
        const session = await start(['primus-fist', mid.id], 10);

        expect(bestPlay(session)).toContain(mid.id);
      });

      it('plays a minion that grows when allies are summoned before the others', async () => {
        const session = await start([mid.id, 'portal-guardian'], 10);

        expect(bestPlay(session)).toContain('portal-guardian');
      });
    });
  });

  describe('Primus Fist', () => {
    const sessions: TestSession[] = [];

    afterEach(() => {
      for (const session of sessions.splice(0)) session.shutdown();
    });

    it('is summoned next to an ally, and is worth its buff there', async () => {
      const session = await TestSession.builder()
        .withBlueprints(filler)
        .withPlayer1Deck(deckOf(filler.id, 10))
        .withPlayer2Deck(deckOf(filler.id, 10))
        .build();
      sessions.push(session);
      await session.waitForSnapshot(isMainPhase);
      const primus = await session.addCardToHand(p1, 'primus-fist');
      const hints = primus.blueprint.aiHints as MinionBlueprint['aiHints'];
      const valueAlone = hints.shouldPlay(session.game, primus as never);

      await session.addMinionToBoard(p1, filler.id, 'base', 2);
      const nextToAlly = session.getBoardSpace(p1, 'base', 1);
      const awayFromAlly = session.getBoardSpace(p1, 'base', 4);

      expect(hints.shouldPlay(session.game, primus as never)).toBeGreaterThan(valueAlone);
      expect(
        hints.shouldSummonAt(session.game, primus as never, nextToAlly)
      ).toBeGreaterThan(
        hints.shouldSummonAt(session.game, primus as never, awayFromAlly)
      );
    });
  });

  describe('evaluatePass', () => {
    const sessions: TestSession[] = [];

    afterEach(() => {
      for (const session of sessions.splice(0)) session.shutdown();
    });

    it('ending the turn with cards worth playing costs the draws they block', async () => {
      const session = await TestSession.builder()
        .withBlueprints(filler)
        .withPlayer1Deck(deckOf(filler.id, 10))
        .withPlayer2Deck(deckOf(filler.id, 10))
        .build();
      sessions.push(session);
      await session.waitForSnapshot(isMainPhase);
      const player = session.player2;
      // 2 cards in hand: keeping both means drawing 3 instead of 5
      while (player.cardManager.hand.length > 2) {
        player.cardManager.discard(player.cardManager.hand[0]);
      }
      await session.pass(p1);
      expect(session.game.turnSystem.willPassEndTurn).toBe(true);

      expect(evaluatePass(session.game, player, { heldCards: 2 })).toBe(
        evaluatePass(session.game, player) - evaluateCardsGained(player, player, 2)
      );
    });
  });
});
