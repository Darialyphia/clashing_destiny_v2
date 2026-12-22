import { afterEach, describe, expect, it, vi } from 'vitest';
import { AIMoveEvaluator } from '../../src/ai/ai-move-evaluator';
import { evaluateDestroy, evaluatePlayedMinionImpact } from '../../src/ai/evaluation';
import { defaultAIMinion } from '../../src/ai/hint-personas';
import { CARD_LOCATIONS } from '../../src/card/card.enums';
import type { AnyCard } from '../../src/card/entities/card.entity';
import type { MinionCard } from '../../src/card/entities/minion.entity';
import { GAME_PHASES, INTERACTION_STATES } from '../../src/game/game.enums';
import { AirdropModifier } from '../../src/modifier/modifiers/airdrop.modifier';
import { InstantModifier } from '../../src/modifier/modifiers/instant.modifier';
import { AbilityDamage } from '../../src/utils/damage';
import { deckOf, makeTestMinion } from '../helpers/test-cards';
import { TEST_PLAYER_IDS, TestSession, type TestPlayerId } from '../helpers/test-session';

const p1 = TEST_PLAYER_IDS.player1;
const p2 = TEST_PLAYER_IDS.player2;
const LEFT = CARD_LOCATIONS.LEFT_BATTLEFIELD;
const RIGHT = CARD_LOCATIONS.RIGHT_BATTLEFIELD;
type Zone = 'base' | typeof LEFT | typeof RIGHT;

const filler = makeTestMinion({ id: 'test-filler', manaSupply: 2, maxHp: 4 });
const fragile = makeTestMinion({ id: 'test-fragile', manaSupply: 2 });

const isMainPhase = (snapshot: any) =>
  snapshot.kind === 'state' && snapshot.state.phase.state === GAME_PHASES.MAIN;

describe('Abyssian minions', () => {
  const sessions: TestSession[] = [];

  afterEach(() => {
    for (const session of sessions.splice(0)) session.shutdown();
  });

  const start = async () => {
    const session = await TestSession.builder()
      .withBlueprints(filler, fragile)
      .withConfig({ SHOULD_PAY_MANA: false })
      .withPlayer1Deck(deckOf(filler.id, 20))
      .withPlayer2Deck(deckOf(filler.id, 20))
      .build();
    sessions.push(session);
    await session.waitForSnapshot(isMainPhase);
    return session;
  };

  // minions placed straight on the board emit no event: the damage makes their effects turn on
  const add = async (
    session: TestSession,
    playerId: TestPlayerId,
    blueprintId: string,
    zone: Zone,
    index: number
  ) => {
    const minion = await session.addMinionToBoard(playerId, blueprintId, zone, index);
    await minion.takeDamage(minion, new AbilityDamage(0));
    return minion;
  };

  const giveInitiativeTo = async (session: TestSession, playerId: TestPlayerId) => {
    const current = session.game.turnSystem.initiativePlayer;
    if (current.id !== playerId) await session.pass(current.id as TestPlayerId);
  };

  const waitForInteraction = (session: TestSession) =>
    vi.waitFor(() =>
      expect(session.game.interaction.getState()).not.toBe(INTERACTION_STATES.IDLE)
    );

  const waitForTargeting = (session: TestSession, label = '') =>
    vi.waitFor(() => {
      const { state, ctx } = session.interaction;
      expect(state).toBe(INTERACTION_STATES.SELECTING_CARDS_ON_BOARD);
      expect((ctx.serialize() as unknown as { label: string }).label).toContain(label);
    });

  const play = async (
    session: TestSession,
    blueprintId: string,
    zone: Zone,
    index: number,
    onEnter?: () => Promise<void>
  ) => {
    const card = await session.addCardToHand<MinionCard>(p1, blueprintId);
    await giveInitiativeTo(session, p1);
    const playing = session.declarePlay(p1, card.id);
    await waitForInteraction(session);
    await session.dispatch({
      type: 'selectSpaceOnBoard',
      payload: { playerId: p1, id: session.getBoardSpace(p1, zone, index).id }
    });
    if (onEnter) {
      await waitForTargeting(session);
      await onEnter();
    }
    await playing;
    return card;
  };

  const select = (session: TestSession, card: AnyCard) =>
    session.dispatch({
      type: 'selectCardOnBoard',
      payload: { playerId: p1, cardId: card.id }
    });

  const attack = async (
    session: TestSession,
    attacker: MinionCard,
    target: MinionCard
  ) => {
    const playerId = attacker.player.id as TestPlayerId;
    await giveInitiativeTo(session, playerId);
    await session.dispatch({
      type: 'declareAttack',
      payload: { playerId, attackerId: attacker.id, targetId: target.id }
    });
  };

  const nextTurn = async (session: TestSession) => {
    const turn = session.game.turnSystem.elapsedTurns;
    const first = session.game.turnSystem.initiativePlayer;
    await session.pass(first.id as TestPlayerId);
    await session.pass(first.opponent.id as TestPlayerId);
    await session.waitForSnapshot(
      snapshot =>
        isMainPhase(snapshot) && session.game.turnSystem.elapsedTurns === turn + 1
    );
  };

  const wraithlings = (session: TestSession, zone?: Zone) =>
    session.player1.minions.filter(
      minion => minion.blueprintId === 'wraithling' && (!zone || minion.location === zone)
    );

  describe('Gloomchaser', () => {
    it('summons a ready Wraithling in the base', async () => {
      const session = await start();
      await play(session, 'gloomchaser', 'base', 0);

      expect(wraithlings(session, 'base')).toHaveLength(1);
      expect(wraithlings(session)[0].isExhausted).toBe(false);
    });

    it('summons nothing when it takes the last space', async () => {
      const session = await start();
      const size = session.player1.boardSide.base.length;
      for (let i = 1; i < size; i++) await add(session, p1, filler.id, 'base', i);

      await play(session, 'gloomchaser', 'base', 0);

      expect(wraithlings(session)).toHaveLength(0);
    });
  });

  describe('Shadow Watcher', () => {
    it('gains +0/+1/+1 for each ally that dies, anywhere', async () => {
      const session = await start();
      const watcher = await add(session, p1, 'shadow-watcher', 'base', 0);
      const inBase = await add(session, p1, filler.id, 'base', 1);
      const atBattlefield = await add(session, p1, 'wraithling', LEFT, 0);
      const { atk, maxHp, commandment } = watcher;

      await inBase.destroy(inBase);
      await atBattlefield.destroy(atBattlefield);

      expect(watcher.atk).toBe(atk + 2);
      expect(watcher.maxHp).toBe(maxHp + 2);
      expect(watcher.commandment).toBe(commandment);
    });

    it('ignores enemies dying, and allies dying while it is in hand', async () => {
      const session = await start();
      const watcher = await add(session, p1, 'shadow-watcher', 'base', 0);
      const inHand = await session.addCardToHand<MinionCard>(p1, 'shadow-watcher');
      const enemy = await add(session, p2, filler.id, LEFT, 0);
      const { atk } = watcher;

      await enemy.destroy(watcher);
      expect(watcher.atk).toBe(atk);

      const ally = await add(session, p1, filler.id, LEFT, 0);
      await ally.destroy(ally);
      expect(watcher.atk).toBe(atk + 1);
      expect(inHand.atk).toBe(atk);
    });

    it('makes the AI value losing another ally less', async () => {
      const session = await start();
      const ally = await add(session, p1, filler.id, LEFT, 0);
      const before = evaluateDestroy(session.game, session.player1, ally);
      await add(session, p1, 'shadow-watcher', 'base', 0);

      expect(evaluateDestroy(session.game, session.player1, ally)).toBeGreaterThan(
        before
      );
    });
  });

  describe('Nightsorrow Assassin', () => {
    it('can be played at a battlefield, without giving the initiative', async () => {
      const session = await start();
      const assassin = await play(session, 'nightsorrow-assassin', LEFT, 0);

      expect(assassin.location).toBe(LEFT);
      expect(assassin.isExhausted).toBe(false);
      expect(session.game.turnSystem.initiativePlayer.id).toBe(p1);
    });

    const getAIPosition = async (session: TestSession, blueprintId: string) => {
      const card = await session.addCardToHand<MinionCard>(p1, blueprintId);
      await giveInitiativeTo(session, p1);
      void session.declarePlay(p1, card.id);
      await waitForInteraction(session);
      const [best] = new AIMoveEvaluator(session.game, p1).getPossibleMoves();
      const space = session.game.boardSystem.getBoardSpaceById(
        (best.input.payload as { id: string }).id
      );
      return space?.position.zone;
    };

    it('is dropped by the AI where it can destroy an enemy, otherwise in base', async () => {
      // neither player can win a battlefield by scoring there: only the kill is left to gain
      for (const [hasTarget, zone] of [
        [true, RIGHT],
        [false, 'base']
      ] as const) {
        const session = await start();
        for (const side of [session.player1.boardSide, session.player2.boardSide]) {
          side.leftBattlefield.setScore(side === session.player1.boardSide ? 20 : 0);
          side.rightBattlefield.setScore(side === session.player1.boardSide ? 20 : 0);
        }
        if (hasTarget) {
          const enemy = await add(session, p2, 'gloomchaser', RIGHT, 0);
          await enemy.exhaust();
        }
        expect(await getAIPosition(session, 'nightsorrow-assassin')).toBe(zone);
      }
    });

    it('is worth more for the AI than the same minion acting two actions later', async () => {
      const session = await start();
      const assassin = await session.addCardToHand<MinionCard>(
        p1,
        'nightsorrow-assassin'
      );
      const enemy = await add(session, p2, 'gloomchaser', LEFT, 0);
      await enemy.exhaust();
      const withKeywords = evaluatePlayedMinionImpact(session.game, assassin);

      await assassin.modifiers.remove(InstantModifier);
      await assassin.modifiers.remove(AirdropModifier);

      expect(withKeywords).toBeGreaterThan(
        evaluatePlayedMinionImpact(session.game, assassin)
      );
    });
  });

  describe('Shadow Dancer', () => {
    const killAllyAt = async (session: TestSession, zone: Zone, index: number) => {
      const ally = await add(session, p1, 'wraithling', zone, index);
      await ally.destroy(ally);
    };

    it('gains 1 influence at its own battlefield whenever an ally dies at any battlefield', async () => {
      const session = await start();
      await add(session, p1, 'shadow-dancer', LEFT, 0);
      const { leftBattlefield, rightBattlefield } = session.player1.boardSide;

      await killAllyAt(session, LEFT, 1);
      await killAllyAt(session, LEFT, 1);
      await killAllyAt(session, RIGHT, 0);

      expect(leftBattlefield.commandmentScore).toBe(3);
      expect(rightBattlefield.commandmentScore).toBe(0);
    });

    it('ignores allies dying in base, and enemies', async () => {
      const session = await start();
      await add(session, p1, 'shadow-dancer', LEFT, 0);
      const enemy = await add(session, p2, filler.id, LEFT, 0);

      await killAllyAt(session, 'base', 0);
      await enemy.destroy(enemy);

      for (const player of [session.player1, session.player2]) {
        expect(player.boardSide.leftBattlefield.commandmentScore).toBe(0);
        expect(player.boardSide.rightBattlefield.commandmentScore).toBe(0);
      }
    });

    it('makes the AI value staying ready while an ally could die', async () => {
      const session = await start();
      const dancer = await add(session, p1, 'shadow-dancer', LEFT, 0);
      await add(session, p1, 'wraithling', RIGHT, 0);
      const { aiHints } = dancer.blueprint;
      // what scoring is worth on top of the default evaluation
      const scoringBonus = () =>
        aiHints.shouldScore(session.game, dancer) -
        defaultAIMinion.shouldScore(session.game, dancer);

      expect(scoringBonus()).toBe(0);

      const enemy = await add(session, p2, fragile.id, RIGHT, 0);
      expect(scoringBonus()).toBeLessThan(0);

      await enemy.exhaust();
      expect(scoringBonus()).toBe(0);
    });

    it('does nothing while in base', async () => {
      const session = await start();
      await add(session, p1, 'shadow-dancer', 'base', 0);

      await killAllyAt(session, LEFT, 0);

      expect(session.player1.boardSide.leftBattlefield.commandmentScore).toBe(0);
    });

    it('does nothing while exhausted', async () => {
      const session = await start();
      const dancer = await add(session, p1, 'shadow-dancer', LEFT, 0);

      await dancer.exhaust();
      await killAllyAt(session, LEFT, 1);

      expect(session.player1.boardSide.leftBattlefield.commandmentScore).toBe(0);
    });
  });

  describe('Bloodmoon Priestess', () => {
    it('summons a Wraithling each time an ally dies, Wraithlings included', async () => {
      const session = await start();
      await add(session, p1, 'bloodmoon-priestess', 'base', 0);
      const ally = await add(session, p1, filler.id, LEFT, 0);

      await ally.destroy(ally);
      const [first, ...others] = wraithlings(session, 'base');
      expect(first.isExhausted).toBe(true);
      expect(others).toHaveLength(0);

      await first.destroy(first);
      const replacements = wraithlings(session, 'base');
      expect(replacements).toHaveLength(1);
      expect(replacements[0].equals(first)).toBe(false);
      expect(replacements[0].isExhausted).toBe(true);

      await nextTurn(session);
      expect(replacements[0].isExhausted).toBe(false);
    });

    it('does nothing while exhausted', async () => {
      const session = await start();
      const priestess = await add(session, p1, 'bloodmoon-priestess', 'base', 0);
      const ally = await add(session, p1, filler.id, LEFT, 0);

      await priestess.exhaust();
      await ally.destroy(ally);

      expect(wraithlings(session)).toHaveLength(0);
    });

    it('makes the AI value staying ready while an ally could die', async () => {
      const session = await start();
      const priestess = await add(session, p1, 'bloodmoon-priestess', LEFT, 0);
      await add(session, p1, 'wraithling', RIGHT, 0);
      const { aiHints } = priestess.blueprint;
      const scoringBonus = () =>
        aiHints.shouldScore(session.game, priestess) -
        defaultAIMinion.shouldScore(session.game, priestess);

      expect(scoringBonus()).toBe(0);

      await add(session, p2, fragile.id, RIGHT, 0);
      const withOneEnemy = scoringBonus();
      expect(withOneEnemy).toBeLessThan(0);

      // a single enemy cannot destroy two allies in a turn
      await add(session, p1, 'wraithling', RIGHT, 1);
      expect(scoringBonus()).toBe(withOneEnemy);
    });

    it('does not trigger on its own death', async () => {
      const session = await start();
      const priestess = await add(session, p1, 'bloodmoon-priestess', 'base', 0);

      await priestess.destroy(priestess);

      expect(wraithlings(session)).toHaveLength(0);
    });
  });

  describe('Black Solus', () => {
    it('has +1 Influence for each ally Wraithling at his battlefield', async () => {
      const session = await start();
      const solus = await add(session, p1, 'black-solus', LEFT, 0);
      const { atk, commandment } = solus;

      const here = await add(session, p1, 'wraithling', LEFT, 1);
      await add(session, p1, 'wraithling', RIGHT, 0);
      await add(session, p1, 'wraithling', 'base', 0);
      await add(session, p2, 'wraithling', LEFT, 0);
      expect(solus.commandment).toBe(commandment + 1);
      expect(solus.atk).toBe(atk);

      await here.destroy(here);
      expect(solus.commandment).toBe(commandment);
    });
  });

  describe('Arcane Devourer', () => {
    it('destroys an ally to Reserve 2 cards', async () => {
      const session = await start();
      const ally = await add(session, p1, 'wraithling', 'base', 1);

      await play(session, 'arcane-devourer', 'base', 0, () => select(session, ally));

      expect(ally.isAlive).toBe(false);
      expect(session.getCardsInReserve(p1)).toHaveLength(2);
    });

    it('reserves nothing when the sacrifice is declined', async () => {
      const session = await start();
      const ally = await add(session, p1, 'wraithling', 'base', 1);

      await play(session, 'arcane-devourer', 'base', 0, () =>
        session.cancelInteraction(p1)
      );

      expect(ally.isAlive).toBe(true);
      expect(session.getCardsInReserve(p1)).toHaveLength(0);
    });
  });

  describe('Nocturne', () => {
    it('gives +1 Attack to ally Wraithlings while on the board', async () => {
      const session = await start();
      await play(session, 'gloomchaser', 'base', 0);
      const [token] = wraithlings(session);
      const enemyToken = await add(session, p2, 'wraithling', LEFT, 0);

      const nocturne = await play(session, 'nocturne', 'base', 5);
      expect(token.atk).toBe(2);
      expect(enemyToken.atk).toBe(1);

      await nocturne.destroy(nocturne);
      expect(token.atk).toBe(1);
    });

    it('deals 1 damage in front of a Wraithling dying at a battlefield', async () => {
      const session = await start();
      await add(session, p1, 'nocturne', 'base', 0);
      const token = await add(session, p1, 'wraithling', LEFT, 1);
      const inFront = await add(session, p2, filler.id, LEFT, 1);
      const beside = await add(session, p2, filler.id, LEFT, 0);

      await token.takeDamage(beside, new AbilityDamage(1));

      expect(inFront.remainingHp).toBe(3);
      expect(beside.remainingHp).toBe(4);
    });

    it('resolves when the Wraithling dies attacking the enemy in front of it', async () => {
      const session = await start();
      await play(session, 'nocturne', 'base', 0);
      const token = await add(session, p1, 'wraithling', LEFT, 1);
      const enemy = await add(session, p2, filler.id, LEFT, 1);

      await attack(session, token, enemy);

      expect(token.isAlive).toBe(false);
      // 2 from the buffed attack, 1 from Nocturne
      expect(enemy.remainingHp).toBe(1);
    });
  });

  describe('Reaper of the Nine Moons', () => {
    it('reserves a copy of the minion it kills', async () => {
      const session = await start();
      const reaper = await add(session, p1, 'reaper-of-the-nine-moons', LEFT, 0);
      const enemy = await add(session, p2, fragile.id, LEFT, 0);

      await attack(session, reaper, enemy);

      const reserve = session.getCardsInReserve(p1);
      expect(reserve.map(card => card.blueprintId)).toEqual([fragile.id]);
      expect(reserve[0].player.id).toBe(p1);
      expect(enemy.location).toBe(CARD_LOCATIONS.DISCARD_PILE);
    });
  });

  describe('Spectral Revenant', () => {
    it('costs 1 less for each ally minion that died this turn', async () => {
      const session = await start();
      const revenant = await session.addCardToHand<MinionCard>(p1, 'spectral-revenant');
      const cost = revenant.manaCost;

      for (const index of [0, 1]) {
        const ally = await add(session, p1, 'wraithling', LEFT, index);
        await ally.destroy(ally);
      }
      const enemy = await add(session, p2, filler.id, LEFT, 0);
      await enemy.destroy(enemy);
      expect(revenant.manaCost).toBe(cost - 2);

      await nextTurn(session);
      expect(revenant.manaCost).toBe(cost);
    });

    it('can be played at a battlefield', async () => {
      const session = await start();
      const revenant = await play(session, 'spectral-revenant', RIGHT, 1);
      expect(revenant.location).toBe(RIGHT);
    });
  });

  describe('Furiosa', () => {
    it('readies and gains +2 Attack this turn when an ally dies here, once per turn', async () => {
      const session = await start();
      const furiosa = await add(session, p1, 'furiosa', LEFT, 0);
      const first = await add(session, p1, 'wraithling', LEFT, 1);
      const second = await add(session, p1, 'wraithling', LEFT, 2);
      const { atk } = furiosa;

      await furiosa.exhaust();
      await first.destroy(first);
      expect(furiosa.isExhausted).toBe(false);
      expect(furiosa.atk).toBe(atk + 2);

      await furiosa.exhaust();
      await second.destroy(second);
      expect(furiosa.isExhausted).toBe(true);
      expect(furiosa.atk).toBe(atk + 2);

      await nextTurn(session);
      expect(furiosa.atk).toBe(atk);
    });

    it('ignores allies dying elsewhere', async () => {
      const session = await start();
      const furiosa = await add(session, p1, 'furiosa', LEFT, 0);
      const ally = await add(session, p1, 'wraithling', RIGHT, 0);
      await furiosa.exhaust();

      await ally.destroy(ally);

      expect(furiosa.isExhausted).toBe(true);
    });
  });

  describe('Lilithe Blightchaser', () => {
    it('fills the battlefield with Wraithlings when she engages', async () => {
      const session = await start();
      const lilithe = await add(session, p1, 'lilithe-blightchaser', 'base', 0);
      const ally = await add(session, p1, filler.id, LEFT, 0);

      await giveInitiativeTo(session, p1);
      await session.move(p1, lilithe.id, LEFT, 1);

      expect(lilithe.location).toBe(LEFT);
      expect(ally.location).toBe(LEFT);
      expect(wraithlings(session, LEFT)).toHaveLength(1);
      expect(wraithlings(session, RIGHT)).toHaveLength(0);
    });
  });

  describe('Abyssal Crawler', () => {
    it('makes the minion in front of it take 1 more damage when it engages', async () => {
      const session = await start();
      const crawler = await add(session, p1, 'abyssal-crawler', 'base', 0);
      const inFront = await add(session, p2, filler.id, LEFT, 1);
      const other = await add(session, p2, filler.id, LEFT, 0);

      await giveInitiativeTo(session, p1);
      await session.move(p1, crawler.id, LEFT, 1);
      await inFront.takeDamage(crawler, new AbilityDamage(1));
      await other.takeDamage(crawler, new AbilityDamage(1));

      expect(inFront.remainingHp).toBe(inFront.maxHp - 2);
      expect(other.remainingHp).toBe(other.maxHp - 1);
    });

    it('stacks, and does not turn no damage into damage', async () => {
      const session = await start();
      const target = await add(session, p2, filler.id, LEFT, 0);
      for (const index of [0, 1]) {
        const crawler = await add(session, p1, 'abyssal-crawler', 'base', index);
        await giveInitiativeTo(session, p1);
        await session.move(p1, crawler.id, LEFT, 0);
        await crawler.destroy(crawler);
      }

      await target.takeDamage(target, new AbilityDamage(0));
      expect(target.remainingHp).toBe(target.maxHp);

      await target.takeDamage(target, new AbilityDamage(1));
      expect(target.remainingHp).toBe(target.maxHp - 3);
    });

    it('wears off when the minion leaves the board', async () => {
      const session = await start();
      const crawler = await add(session, p1, 'abyssal-crawler', 'base', 0);
      const target = await add(session, p2, filler.id, LEFT, 0);
      await giveInitiativeTo(session, p1);
      await session.move(p1, crawler.id, LEFT, 0);

      await target.addToHand();

      expect(new AbilityDamage(1).getFinalAmount(target)).toBe(1);
    });
  });

  describe('Blood Siren', () => {
    it('drains the enemy in front of it, only while it is there', async () => {
      const session = await start();
      const strong = await add(session, p2, 'black-solus', LEFT, 0);
      const { atk: enemyAtk, commandment: enemyCmd } = strong;
      const siren = await add(session, p1, 'blood-siren', LEFT, 0);

      expect([siren.commandment, siren.atk]).toEqual([2, 2]);
      expect([strong.commandment, strong.atk]).toEqual([enemyCmd - 1, enemyAtk - 1]);

      await giveInitiativeTo(session, p2);
      await session.move(p2, strong.id, 'base', 0);

      expect([siren.commandment, siren.atk]).toEqual([1, 1]);
      expect([strong.commandment, strong.atk]).toEqual([enemyCmd, enemyAtk]);
    });

    it('ignores enemies elsewhere on the battlefield, and gives the stats back when it dies', async () => {
      const session = await start();
      const inFront = await add(session, p2, 'black-solus', LEFT, 0);
      const other = await add(session, p2, 'black-solus', LEFT, 1);
      const { atk } = other;
      const siren = await add(session, p1, 'blood-siren', LEFT, 0);

      expect(other.atk).toBe(atk);
      expect(inFront.atk).toBe(atk - 1);

      await siren.destroy(siren);
      expect(inFront.atk).toBe(atk);
    });

    it('is worth more for the AI in front of an enemy', async () => {
      const session = await start();
      await add(session, p2, filler.id, LEFT, 0);
      const siren = await add(session, p1, 'blood-siren', 'base', 0);
      const worth = (index: number) =>
        siren.blueprint.aiHints.shouldMove(
          session.game,
          siren,
          session.getBoardSpace(p1, LEFT, index)
        );

      expect(worth(0)).toBeGreaterThan(worth(1));
    });
  });

  describe('Gibbet', () => {
    const die = async (session: TestSession, index = 0) => {
      const gibbet = await add(session, p1, 'gibbet', LEFT, index);
      await gibbet.takeDamage(gibbet, new AbilityDamage(10));
      expect(gibbet.location).toBe(CARD_LOCATIONS.DISCARD_PILE);
      return gibbet;
    };

    it('comes back ready and undamaged at the end of the turn, for 1 mana', async () => {
      const session = await start();
      const gibbet = await die(session);
      session.player1.manaManager.set(1);
      const spend = vi.spyOn(session.player1.manaManager, 'spend');

      await nextTurn(session);

      expect(gibbet.location).toBe(CARD_LOCATIONS.BASE);
      expect(gibbet.remainingHp).toBe(gibbet.maxHp);
      expect(gibbet.isExhausted).toBe(false);
      expect(spend.mock.calls).toEqual([[1]]);
    });

    it('stays in the discard pile without the mana, until it can be paid for', async () => {
      const session = await start();
      const gibbet = await die(session);

      session.player1.manaManager.set(0);
      await nextTurn(session);
      expect(gibbet.location).toBe(CARD_LOCATIONS.DISCARD_PILE);

      session.player1.manaManager.set(1);
      await nextTurn(session);
      expect(gibbet.location).toBe(CARD_LOCATIONS.BASE);
    });

    it('pays for each copy', async () => {
      const session = await start();
      const gibbets = [await die(session, 0), await die(session, 1)];
      session.player1.manaManager.set(1);

      await nextTurn(session);

      expect(gibbets.map(gibbet => gibbet.location).sort()).toEqual(
        [CARD_LOCATIONS.BASE, CARD_LOCATIONS.DISCARD_PILE].sort()
      );
    });

    it('pays nothing when the base is full', async () => {
      const session = await start();
      const gibbet = await die(session);
      for (const index of session.player1.boardSide.base.keys()) {
        await add(session, p1, filler.id, 'base', index);
      }
      const spend = vi.spyOn(session.player1.manaManager, 'spend');
      session.player1.manaManager.set(1);

      await nextTurn(session);

      expect(gibbet.location).toBe(CARD_LOCATIONS.DISCARD_PILE);
      expect(spend).not.toHaveBeenCalled();
    });

    it('comes back from anywhere it was discarded, but not from the hand or once banished', async () => {
      const session = await start();
      const discarded = await session.addCardToHand<MinionCard>(p1, 'gibbet');
      const inHand = await session.addCardToHand<MinionCard>(p1, 'gibbet');
      const banished = await session.addCardToHand<MinionCard>(p1, 'gibbet');
      await discarded.discard();
      await banished.sendToBanishPile();
      session.player1.manaManager.set(5);

      await nextTurn(session);

      expect(discarded.location).toBe(CARD_LOCATIONS.BASE);
      expect(inHand.location).toBe(CARD_LOCATIONS.HAND);
      expect(banished.location).toBe(CARD_LOCATIONS.BANISH_PILE);
    });

    it('costs the AI less to lose while its return can be paid for', async () => {
      const session = await start();
      const gibbet = await add(session, p1, 'gibbet', LEFT, 0);
      const loss = () => evaluateDestroy(session.game, session.player1, gibbet);

      session.player1.manaManager.set(0);
      const forGood = loss();
      session.player1.manaManager.set(1);

      expect(loss()).toBeGreaterThan(forGood);
      expect(loss()).toBeLessThan(0);
    });
  });

  const bury = async (session: TestSession, blueprintId: string, index: number) => {
    const minion = await add(session, p1, blueprintId, 'base', index);
    await minion.destroy(minion);
    return minion;
  };

  // comparing the cards themselves would print the whole game when it fails
  const ids = (cards: Iterable<AnyCard>) => [...cards].map(card => card.id);

  const waitForCardChoice = (session: TestSession) =>
    vi.waitFor(() =>
      expect(session.interaction.state).toBe(INTERACTION_STATES.CHOOSING_CARDS)
    );

  // plays a minion whose On Enter offers cards from the discard pile, and picks some of them
  const playChoosing = async (
    session: TestSession,
    blueprintId: string,
    getPicked: () => AnyCard[]
  ) => {
    const card = await session.addCardToHand<MinionCard>(p1, blueprintId);
    await giveInitiativeTo(session, p1);
    const playing = session.declarePlay(p1, card.id);
    await waitForInteraction(session);
    await session.dispatch({
      type: 'selectSpaceOnBoard',
      payload: { playerId: p1, id: session.getBoardSpace(p1, 'base', 0).id }
    });
    await waitForCardChoice(session);
    const { playerConfig } = session.interaction.ctx.serialize() as unknown as {
      playerConfig: Record<string, { choices: string[]; maxChoiceCount: number }>;
    };
    const { choices } = playerConfig[p1];
    await session.dispatch({
      type: 'chooseCards',
      payload: {
        playerId: p1,
        indices: getPicked().map(picked => choices.indexOf(picked.id))
      }
    });
    await playing;
    return { card, choices };
  };

  describe('Skull Prophet', () => {
    it('mills 3 cards, then reserves a minion from the discard pile', async () => {
      const session = await start();
      const { cardManager } = session.player1;
      const dead = await bury(session, 'black-solus', 1);
      const milled = cardManager.mainDeck.peek(3);
      const deckSize = cardManager.mainDeck.remaining;

      const { choices } = await playChoosing(session, 'skull-prophet', () => [dead]);

      expect(cardManager.mainDeck.remaining).toBe(deckSize - 3);
      expect(choices).toEqual(ids([dead, ...milled]));
      expect(ids(session.getCardsInReserve(p1))).toEqual([dead.id]);
      expect(ids(cardManager.discardPile)).toEqual(ids(milled));
    });

    it('can reserve nothing', async () => {
      const session = await start();
      await playChoosing(session, 'skull-prophet', () => []);

      expect(session.getCardsInReserve(p1)).toHaveLength(0);
      expect(session.player1.cardManager.discardPile.size).toBe(3);
    });

    it('brings back a minion without the damage and buffs it died with', async () => {
      const session = await start();
      const dead = await add(session, p1, 'shadow-watcher', 'base', 1);
      const { atk, maxHp } = dead;
      await bury(session, fragile.id, 2);
      expect(dead.atk).toBe(atk + 1);
      await dead.takeDamage(dead, new AbilityDamage(10));

      await playChoosing(session, 'skull-prophet', () => [dead]);

      expect([dead.atk, dead.remainingHp]).toEqual([atk, maxHp]);
    });
  });

  describe('Bone Crusher', () => {
    it('banishes the chosen minions and gains +0/+1/+1 for each', async () => {
      const session = await start();
      const kept = await bury(session, filler.id, 1);
      const eaten = [
        await bury(session, 'wraithling', 1),
        await bury(session, filler.id, 1)
      ];

      const { card } = await playChoosing(session, 'bone-crusher', () => eaten);

      const { atk, maxHp, commandment } = card.blueprint;
      expect([card.commandment, card.atk, card.maxHp]).toEqual([
        commandment,
        atk + 2,
        maxHp + 2
      ]);
      expect(eaten.map(minion => minion.location)).toEqual([
        CARD_LOCATIONS.BANISH_PILE,
        CARD_LOCATIONS.BANISH_PILE
      ]);
      expect(kept.location).toBe(CARD_LOCATIONS.DISCARD_PILE);
    });

    it('asks nothing when the discard pile is empty', async () => {
      const session = await start();
      const crusher = await play(session, 'bone-crusher', 'base', 0);
      expect(crusher.atk).toBe(crusher.blueprint.atk);
    });
  });

  describe('Klaxon', () => {
    const hit = async (minion: MinionCard) => {
      const { remainingHp } = minion;
      await minion.takeDamage(minion, new AbilityDamage(1));
      return remainingHp - minion.remainingHp;
    };

    it('makes enemies at its battlefield take 2 more damage, while they are there', async () => {
      const session = await start();
      await add(session, p1, 'klaxon', LEFT, 0);
      const here = await add(session, p2, 'black-solus', LEFT, 2);
      const elsewhere = await add(session, p2, filler.id, RIGHT, 0);
      const ally = await add(session, p1, filler.id, LEFT, 1);

      expect(await hit(here)).toBe(3);
      expect(await hit(elsewhere)).toBe(1);
      expect(await hit(ally)).toBe(1);

      await giveInitiativeTo(session, p2);
      await session.move(p2, here.id, 'base', 0);
      expect(await hit(here)).toBe(1);
    });

    it('does nothing from the base, and stops when it dies', async () => {
      const session = await start();
      const enemy = await add(session, p2, 'black-solus', LEFT, 0);
      await add(session, p1, 'klaxon', 'base', 0);
      expect(await hit(enemy)).toBe(1);

      const klaxon = await add(session, p1, 'klaxon', LEFT, 0);
      expect(await hit(enemy)).toBe(3);

      await klaxon.destroy(klaxon);
      expect(new AbilityDamage(1).getFinalAmount(enemy)).toBe(1);
    });

    it.each([
      ['before', true],
      ['after', false]
    ])(
      'stacks with the Vulnerable of a Crawler played %s it, which outlasts it',
      async (_, crawlerFirst) => {
        const session = await start();
        const enemy = await add(session, p2, 'black-solus', LEFT, 0);
        const crawl = async () => {
          const crawler = await add(session, p1, 'abyssal-crawler', 'base', 0);
          await giveInitiativeTo(session, p1);
          await session.move(p1, crawler.id, LEFT, 0);
        };
        if (crawlerFirst) await crawl();
        const klaxons = [
          await add(session, p1, 'klaxon', LEFT, 1),
          await add(session, p1, 'klaxon', LEFT, 2)
        ];
        if (!crawlerFirst) await crawl();
        const damage = () => new AbilityDamage(1).getFinalAmount(enemy);

        expect(damage()).toBe(6);
        await klaxons[0].destroy(klaxons[0]);
        expect(damage()).toBe(4);
        await klaxons[1].destroy(klaxons[1]);
        expect(damage()).toBe(2);
      }
    );

    it('is worth more for the AI where there are more enemies', async () => {
      const session = await start();
      const klaxon = await add(session, p1, 'klaxon', 'base', 0);
      const bonus = (zone: typeof LEFT | typeof RIGHT) => {
        const space = session.getBoardSpace(p1, zone, 0);
        return (
          klaxon.blueprint.aiHints.shouldMove(session.game, klaxon, space) -
          defaultAIMinion.shouldMove(session.game, klaxon, space)
        );
      };
      await add(session, p2, filler.id, LEFT, 0);
      await add(session, p2, filler.id, LEFT, 1);
      await add(session, p2, filler.id, RIGHT, 0);

      expect(bonus(RIGHT)).toBeGreaterThan(0);
      expect(bonus(LEFT)).toBeGreaterThan(bonus(RIGHT));
    });
  });

  describe('Nightshroud', () => {
    it('destroys an ally to deal 3 damage to an enemy at a battlefield', async () => {
      const session = await start();
      const ally = await add(session, p1, 'wraithling', 'base', 1);
      const enemy = await add(session, p2, filler.id, LEFT, 0);

      await play(session, 'nightshroud', 'base', 0, async () => {
        // resolves with the whole effect, which waits for the second target
        const striking = select(session, enemy);
        await waitForTargeting(session, 'ally');
        await select(session, ally);
        await striking;
      });

      expect(ally.isAlive).toBe(false);
      expect(enemy.remainingHp).toBe(1);
    });

    it('does nothing when the sacrifice is declined', async () => {
      const session = await start();
      const ally = await add(session, p1, 'wraithling', 'base', 1);
      const enemy = await add(session, p2, filler.id, LEFT, 0);

      await play(session, 'nightshroud', 'base', 0, async () => {
        const striking = select(session, enemy);
        await waitForTargeting(session, 'ally');
        await session.cancelInteraction(p1);
        await striking;
      });

      expect(ally.isAlive).toBe(true);
      expect(enemy.remainingHp).toBe(4);
    });

    it('cannot sacrifice itself', async () => {
      const session = await start();
      const enemy = await add(session, p2, filler.id, LEFT, 0);

      const nightshroud = await play(session, 'nightshroud', 'base', 0);

      expect(nightshroud.isAlive).toBe(true);
      expect(enemy.remainingHp).toBe(4);
    });
  });
});
