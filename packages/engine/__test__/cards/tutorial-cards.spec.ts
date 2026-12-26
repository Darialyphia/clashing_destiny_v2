import { afterEach, describe, expect, it, vi } from 'vitest';
import { CARD_LOCATIONS } from '../../src/card/card.enums';
import type { MinionCard } from '../../src/card/entities/minion.entity';
import { GAME_PHASES, INTERACTION_STATES } from '../../src/game/game.enums';
import { GAME_EVENTS } from '../../src/game/game.events';
import { TEST_PLAYER_IDS, TestSession, type TestPlayerId } from '../helpers/test-session';
import { deckOf, makeTestMinion } from '../helpers/test-cards';

const p1 = TEST_PLAYER_IDS.player1;
const p2 = TEST_PLAYER_IDS.player2;
const LEFT = CARD_LOCATIONS.LEFT_BATTLEFIELD;

// deck filler with fixed stats, so tuning the tutorial cards doesn't affect these tests
const filler = makeTestMinion({ id: 'test-filler', manaSupply: 2, manaCost: 3 });

const isMainPhase = (snapshot: any) =>
  snapshot.kind === 'state' && snapshot.state.phase.state === GAME_PHASES.MAIN;

describe('Tutorial cards', () => {
  const sessions: TestSession[] = [];

  afterEach(() => {
    for (const session of sessions.splice(0)) session.shutdown();
  });

  /** Every battlefield gets `location` when one is given, and the no-effect test Location otherwise. */
  const start = async (location?: string) => {
    const locations = location ? deckOf(location, 4) : [];
    const session = await TestSession.builder()
      .withBlueprints(filler)
      .withConfig({
        SHOULD_PAY_MANA: false,
        ALLOW_SCRIPTED_INPUTS: true,
        // no replace at the start of a turn, so passing to the next turn needs no choice
        CARDS_MULLIGANED_PER_TURN: 0
      })
      .withPlayer1Deck([...deckOf(filler.id, 10), ...locations])
      .withPlayer2Deck([...deckOf(filler.id, 10), ...locations])
      .build();
    sessions.push(session);
    await session.waitForSnapshot(isMainPhase);
    return session;
  };

  const waitForInteraction = (session: TestSession) =>
    vi.waitFor(() =>
      expect(session.game.interaction.getState()).not.toBe(INTERACTION_STATES.IDLE)
    );

  /**
   * Plays a minion from the hand to the first space of the Base. Its On Enter target,
   * if any, is picked with `target`.
   */
  const playMinion = async (
    session: TestSession,
    blueprintId: string,
    { player = p1, target }: { player?: TestPlayerId; target?: MinionCard } = {}
  ) => {
    const card = await session.addCardToHand<MinionCard>(player, blueprintId);
    const playing = session.declarePlay(player, card.id);
    await waitForInteraction(session);
    await session.dispatch({
      type: 'selectSpaceOnBoard',
      payload: { playerId: player, id: session.getBoardSpace(player, 'base', 0).id }
    });
    if (target) {
      await waitForInteraction(session);
      await session.dispatch({
        type: 'selectCardOnBoard',
        payload: { playerId: player, cardId: target.id }
      });
    }
    await playing;
    return card;
  };

  const attack = (session: TestSession, attacker: MinionCard, target: MinionCard) =>
    session.dispatch({
      type: 'declareAttack',
      payload: {
        playerId: attacker.player.id,
        attackerId: attacker.id,
        targetId: target.id
      }
    });

  const score = (session: TestSession, minion: MinionCard) =>
    session.dispatch({
      type: 'score',
      payload: { playerId: minion.player.id, minionId: minion.id }
    });

  const playToNextTurn = async (session: TestSession) => {
    const turn = session.game.turnSystem.elapsedTurns;
    const first = session.game.turnSystem.initiativePlayer;
    await session.pass(first.id as typeof p1);
    await session.pass(first.opponent.id as typeof p1);
    await session.waitForSnapshot(
      snapshot =>
        isMainPhase(snapshot) && session.game.turnSystem.elapsedTurns === turn + 1
    );
  };

  it('Sunstone Templar deals 1 damage to an enemy minion when it enters', async () => {
    const session = await start();
    const sentry = await session.addMinionToBoard(p2, 'tutorial-xaan-sentry', LEFT, 0);

    await playMinion(session, 'tutorial-sunstone-templar', { target: sentry });

    expect(sentry.remainingHp).toBe(2);
  });

  it('Quartermaster reserves the top card of the deck when it enters', async () => {
    const session = await start();
    const [topCard] = session.player1.cardManager.mainDeck.peek(1);

    await playMinion(session, 'tutorial-quartermaster');

    expect([...session.player1.cardManager.reserve]).toEqual([topCard]);
  });

  it('Holy Immolation deals 3 damage to an enemy minion that attacks at its battlefield', async () => {
    const session = await start();
    await session.runScript('placeSecret', {
      playerId: p1,
      blueprintId: 'tutorial-holy-immolation',
      zone: LEFT
    });
    const knight = await session.addMinionToBoard(
      p1,
      'tutorial-silverguard-knight',
      LEFT,
      0
    );
    const executioner = await session.addMinionToBoard(
      p2,
      'tutorial-executioner',
      LEFT,
      0
    );
    await session.pass(p1);

    await attack(session, executioner, knight);

    expect(executioner.isAlive).toBe(false);
    expect(knight.remainingHp).toBe(4);
    expect(session.requireCardByBlueprint(p1, 'tutorial-holy-immolation').manaCost).toBe(
      3
    );
  });

  it('Arclyte Regalia gives a minion +1/+1/+0 this turn', async () => {
    const session = await start();
    const adept = await session.addMinionToBoard(p1, 'tutorial-windblade-adept', LEFT, 0);
    await session.runScript('equipArtifact', {
      playerId: p1,
      blueprintId: 'tutorial-arclyte-regalia',
      spaceId: session.getBoardSpace(p1, 'base', 0).id
    });
    const regalia = session.requireCardByBlueprint(p1, 'tutorial-arclyte-regalia');

    const using = session.useAbility(p1, regalia.id, 'tutorial-arclyte-regalia-ability');
    await waitForInteraction(session);
    await session.dispatch({
      type: 'selectCardOnBoard',
      payload: { playerId: p1, cardId: adept.id }
    });
    await using;

    expect([adept.commandment, adept.atk, adept.maxHp]).toEqual([3, 3, 3]);

    await playToNextTurn(session);

    expect([adept.commandment, adept.atk, adept.maxHp]).toEqual([2, 2, 3]);
  });

  it('Argeon Highmane gives your other minions +1/+0/+0 until the end of the turn when he enters', async () => {
    const session = await start();
    const adept = await session.addMinionToBoard(p1, 'tutorial-windblade-adept', LEFT, 0);
    const initiate = await session.addMinionToBoard(
      p2,
      'tutorial-xaan-initiate',
      LEFT,
      0
    );

    const argeon = await playMinion(session, 'tutorial-argeon-highmane');

    expect([adept.commandment, adept.atk]).toEqual([3, 2]);
    expect(argeon.commandment).toBe(3);
    expect(initiate.commandment).toBe(2);

    await playToNextTurn(session);

    expect(adept.commandment).toBe(2);
  });

  it('Veiled Snare deals 4 damage to an enemy minion that scores at its battlefield, before its influence counts', async () => {
    const session = await start();
    await session.runScript('placeSecret', {
      playerId: p2,
      blueprintId: 'tutorial-veiled-snare',
      zone: LEFT
    });
    const knight = await session.addMinionToBoard(
      p1,
      'tutorial-silverguard-knight',
      LEFT,
      0
    );

    await score(session, knight);

    expect(knight.isAlive).toBe(false);
    expect(session.player1.boardSide.leftBattlefield.commandmentScore).toBe(0);
    expect(session.player2.boardSide.leftBattlefield.secretCard).toBeFalsy();
  });

  it('a triggered secret emits SECRET_TRIGGERED once, revealed, before its effect resolves', async () => {
    const session = await start();
    await session.runScript('placeSecret', {
      playerId: p2,
      blueprintId: 'tutorial-veiled-snare',
      zone: LEFT
    });
    const knight = await session.addMinionToBoard(
      p1,
      'tutorial-silverguard-knight',
      LEFT,
      0
    );
    const triggers: { cardId: string; isRevealed: boolean; isKnightAlive: boolean }[] =
      [];
    session.game.on(GAME_EVENTS.SECRET_TRIGGERED, async event => {
      triggers.push({
        cardId: event.data.card.id,
        isRevealed: event.data.card.isRevealed,
        isKnightAlive: knight.isAlive
      });
    });

    await score(session, knight);

    const secret = session.requireCardByBlueprint(p2, 'tutorial-veiled-snare');
    expect(triggers).toEqual([
      { cardId: secret.id, isRevealed: true, isKnightAlive: true }
    ]);
  });

  it('Veiled Snare only springs once: the next minion that scores there adds its influence', async () => {
    const session = await start();
    await session.runScript('placeSecret', {
      playerId: p2,
      blueprintId: 'tutorial-veiled-snare',
      zone: LEFT
    });
    const adept = await session.addMinionToBoard(p1, 'tutorial-windblade-adept', LEFT, 0);
    const knight = await session.addMinionToBoard(
      p1,
      'tutorial-silverguard-knight',
      LEFT,
      1
    );
    await score(session, adept);
    await session.pass(p2);

    await score(session, knight);

    expect(knight.isAlive).toBe(true);
    expect(session.player1.boardSide.leftBattlefield.commandmentScore).toBe(3);
  });

  describe('Kaleos Xaan', () => {
    it('deals 2 damage to an exhausted enemy minion when he enters', async () => {
      const session = await start();
      const knight = await session.addMinionToBoard(
        p1,
        'tutorial-silverguard-knight',
        LEFT,
        0
      );
      await knight.exhaust();
      await session.pass(p1);

      await playMinion(session, 'tutorial-kaleos-xaan', { player: p2, target: knight });

      expect(knight.remainingHp).toBe(2);
    });

    it('deals no damage when no enemy minion is exhausted', async () => {
      const session = await start();
      const knight = await session.addMinionToBoard(
        p1,
        'tutorial-silverguard-knight',
        LEFT,
        0
      );
      await session.pass(p1);

      await playMinion(session, 'tutorial-kaleos-xaan', { player: p2 });

      expect(knight.remainingHp).toBe(4);
    });
  });

  describe('Locations', () => {
    // moving from the Base, as in a game: Location auras update when the minion arrives
    const deploy = async (
      session: TestSession,
      player: TestPlayerId,
      blueprintId: string,
      index: number
    ) => {
      const minion = await session.addMinionToBoard(player, blueprintId, 'base', index);
      await session.move(player, minion.id, LEFT, index);
      return minion;
    };

    it('Moonlit Pass gives the minions there +1/+0/+0, on both sides', async () => {
      const session = await start('tutorial-moonlit-pass');
      const adept = await deploy(session, p1, 'tutorial-windblade-adept', 0);
      const initiate = await deploy(session, p2, 'tutorial-xaan-initiate', 0);
      const inBase = await session.addMinionToBoard(
        p1,
        'tutorial-windblade-adept',
        'base',
        1
      );

      expect([adept.commandment, adept.atk, adept.maxHp]).toEqual([3, 2, 3]);
      expect(initiate.commandment).toBe(3);
      expect(inBase.commandment).toBe(2);
    });

    it('Sunforge Arena gives the minions there +0/+1/+0, on both sides', async () => {
      const session = await start('tutorial-sunforge-arena');
      const adept = await deploy(session, p1, 'tutorial-windblade-adept', 0);
      const initiate = await deploy(session, p2, 'tutorial-xaan-initiate', 0);
      const inBase = await session.addMinionToBoard(
        p1,
        'tutorial-windblade-adept',
        'base',
        1
      );

      expect([adept.commandment, adept.atk, adept.maxHp]).toEqual([2, 3, 3]);
      expect(initiate.atk).toBe(2);
      expect(inBase.atk).toBe(2);
    });

    it('Xaan Gardens stops ready minions there from being attacked, but not exhausted ones', async () => {
      const session = await start('tutorial-xaan-gardens');
      const adept = await deploy(session, p1, 'tutorial-windblade-adept', 0);
      const ready = await deploy(session, p2, 'tutorial-xaan-initiate', 0);
      await session.pass(p1);
      const exhausted = await deploy(session, p2, 'tutorial-xaan-initiate', 1);
      await exhausted.exhaust();

      expect(ready.canBeAttacked(adept)).toBe(false);
      expect(exhausted.canBeAttacked(adept)).toBe(true);
    });

    it('Mistveil Marsh makes the owner of a minion that scores there draw a card', async () => {
      const session = await start('tutorial-mistveil-marsh');
      const adept = await deploy(session, p1, 'tutorial-windblade-adept', 0);
      await session.pass(p2);
      const handSize = session.getCardsInHand(p1).length;

      await score(session, adept);

      expect(session.getCardsInHand(p1)).toHaveLength(handSize + 1);
      expect(session.getCardsInHand(p2)).toHaveLength(5);
    });
  });
});
