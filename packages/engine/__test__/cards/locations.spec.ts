import { afterEach, describe, expect, it, vi } from 'vitest';
import { evaluateManaGained, getCommandmentAt } from '../../src/ai/evaluation';
import type { MinionBlueprint } from '../../src/card/card-blueprint';
import { CARD_LOCATIONS } from '../../src/card/card.enums';
import type { MinionCard } from '../../src/card/entities/minion.entity';
import { GAME_PHASES, INTERACTION_STATES } from '../../src/game/game.enums';
import { AbilityDamage } from '../../src/utils/damage';
import { deckOf, makeTestMinion } from '../helpers/test-cards';
import { TEST_PLAYER_IDS, TestSession, type TestPlayerId } from '../helpers/test-session';

const p1 = TEST_PLAYER_IDS.player1;
const p2 = TEST_PLAYER_IDS.player2;
const LEFT = CARD_LOCATIONS.LEFT_BATTLEFIELD;
const RIGHT = CARD_LOCATIONS.RIGHT_BATTLEFIELD;
type BattlefieldZone = typeof LEFT | typeof RIGHT;

// 1 atk, 4 hp
const sturdy = makeTestMinion({ id: 'test-sturdy', manaSupply: 2, maxHp: 4 });
const fragile = makeTestMinion({ id: 'test-fragile', manaSupply: 2 });
const scorer: MinionBlueprint = {
  ...makeTestMinion({ id: 'test-scorer', manaSupply: 2, maxHp: 4 }),
  commandment: 2
};

const isMainPhase = (snapshot: any) =>
  snapshot.kind === 'state' && snapshot.state.phase.state === GAME_PHASES.MAIN;

// Locations are symmetrical: every effect is checked for the owner of the location and for their opponent
describe.each([
  { name: 'for its owner', player: p1, opponent: p2 },
  { name: 'for the opponent of its owner', player: p2, opponent: p1 }
])('Locations $name', ({ player, opponent }) => {
  const sessions: TestSession[] = [];

  afterEach(() => {
    for (const session of sessions.splice(0)) session.shutdown();
  });

  // the location belongs to player 1, who has the initiative first: it starts on the left battlefield
  const start = async (locationId: string, rightLocationId?: string) => {
    const session = await TestSession.builder()
      .withBlueprints(sturdy, fragile, scorer)
      .withConfig({ SHOULD_PAY_MANA: false })
      .withPlayer1Deck([...deckOf(sturdy.id, 20), ...deckOf(locationId, 4)])
      .withPlayer2Deck([
        ...deckOf(sturdy.id, 20),
        ...(rightLocationId ? deckOf(rightLocationId, 4) : [])
      ])
      .build();
    sessions.push(session);
    await session.waitForSnapshot(isMainPhase);
    expect(session.player1.boardSide.leftBattlefield.locationCard?.blueprintId).toBe(
      locationId
    );
    return session;
  };

  const add = (
    session: TestSession,
    playerId: TestPlayerId,
    blueprintId: string,
    zone: BattlefieldZone,
    index = 0
  ) =>
    session.addMinionToBoard(playerId, blueprintId, zone, index) as Promise<MinionCard>;

  // minions placed straight on the board emit no event, which is when auras are checked
  const refreshAuras = (minion: MinionCard) =>
    minion.takeDamage(minion, new AbilityDamage(0));

  const giveInitiativeTo = async (session: TestSession, playerId: TestPlayerId) => {
    const current = session.game.turnSystem.initiativePlayer;
    if (current.id !== playerId) await session.pass(current.id as TestPlayerId);
  };

  const score = async (session: TestSession, minion: MinionCard) => {
    const playerId = minion.player.id as TestPlayerId;
    await giveInitiativeTo(session, playerId);
    await session.dispatch({ type: 'score', payload: { playerId, minionId: minion.id } });
    expect(minion.isExhausted).toBe(true);
  };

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

  const endTurn = async (session: TestSession) => {
    const turn = session.game.turnSystem.elapsedTurns;
    for (let i = 0; i < 2; i++) {
      await session.pass(session.game.turnSystem.initiativePlayer.id as TestPlayerId);
    }
    await vi.waitFor(() => {
      expect(session.game.turnSystem.elapsedTurns).toBe(turn + 1);
      expect(session.phase).toBe(GAME_PHASES.MAIN);
    });
  };

  describe('Tideworn Harbor', () => {
    it('lets minions be played at this battlefield only', async () => {
      const session = await start('tideworn-harbor');
      const minion = (await session.addCardToHand(player, sturdy.id)) as MinionCard;

      const zones = minion.potentialSummonPositions.map(space => space.position.zone);
      expect(zones).toContain(CARD_LOCATIONS.BASE);
      expect(zones).toContain(LEFT);
      expect(zones).not.toContain(RIGHT);
    });

    it('plays the minion there', async () => {
      const session = await start('tideworn-harbor');
      const minion = (await session.addCardToHand(player, sturdy.id)) as MinionCard;
      await giveInitiativeTo(session, player);
      // resolves once the minion is played: the position has to be chosen first
      const playing = session.declarePlay(player, minion.id);
      await vi.waitFor(() =>
        expect(session.interaction.state).toBe(
          INTERACTION_STATES.SELECTING_SPACE_ON_BOARD
        )
      );
      await session.dispatch({
        type: 'selectSpaceOnBoard',
        payload: { playerId: player, id: session.getBoardSpace(player, LEFT, 1).id }
      });

      await playing;

      expect(minion.location).toBe(LEFT);
    });

    it('follows the location when it rotates', async () => {
      const session = await start('tideworn-harbor');
      const minion = (await session.addCardToHand(player, sturdy.id)) as MinionCard;
      const harbor = session.player1.boardSide.leftBattlefield.locationCard!;
      // player 2's location leaves the right battlefield, and theirs comes next on the left
      await endTurn(session);

      expect(harbor.location).toBe(RIGHT);
      expect(minion.canBePlayedAt(RIGHT)).toBe(true);
      expect(minion.canBePlayedAt(LEFT)).toBe(false);
    });
  });

  describe('Forgotten Marsh', () => {
    it('still reduces the influence when another one rotates onto the battlefield', async () => {
      const session = await start('austerity', 'austerity');
      const minion = await add(session, player, scorer.id, RIGHT, 0);
      await refreshAuras(minion);
      expect(minion.commandment).toBe(0);

      const incoming = session.player1.boardSide.leftBattlefield.locationCard!;
      await endTurn(session);

      expect(incoming.location).toBe(RIGHT);
      expect(minion.commandment).toBe(0);
      const debuffs = minion.modifiers.list.filter(
        modifier => modifier.modifierType === 'forgotten-marsh-aura'
      );
      expect(debuffs.map(debuff => debuff.stacks)).toEqual([1]);
      expect([...debuffs[0].sources]).toEqual([incoming]);
    });

    it('gives the influence back once no other one replaces it', async () => {
      const session = await start('austerity');
      const minion = await add(session, player, scorer.id, RIGHT, 0);
      await endTurn(session);
      expect(minion.commandment).toBe(0);

      await endTurn(session);
      expect(minion.commandment).toBe(2);
    });
  });

  describe('Vanguard Summit', () => {
    it('gives mana to the first player to reach the influence, once per turn', async () => {
      const session = await start('vanguard-summit');
      const [first, second] = [
        await add(session, player, scorer.id, LEFT, 0),
        await add(session, player, scorer.id, LEFT, 1)
      ];
      const enemies = [
        await add(session, opponent, scorer.id, LEFT, 0),
        await add(session, opponent, scorer.id, LEFT, 1)
      ];
      const mana = session.getPlayer(player).mana;
      const enemyMana = session.getPlayer(opponent).mana;

      await score(session, first);
      await score(session, enemies[0]);
      expect(session.getPlayer(player).mana).toBe(mana);

      await score(session, second);
      expect(session.getPlayer(player).mana).toBe(mana + 2);

      await score(session, enemies[1]);
      expect(session.getPlayer(player).mana).toBe(mana + 2);
      expect(session.getPlayer(opponent).mana).toBe(enemyMana);
    });

    it('makes the AI value reaching the influence first', async () => {
      const session = await start('vanguard-summit');
      const minion = await add(session, player, scorer.id, LEFT);
      const owner = session.getPlayer(player);
      const evaluate = () =>
        session.game.aiEvaluation.evaluate('score', 0, { player: owner, minion });

      await refreshAuras(minion);
      expect(evaluate()).toBe(0);
      owner.boardSide.leftBattlefield.setScore(2);
      expect(evaluate()).toBe(evaluateManaGained(owner, owner, 2));
      owner.opponent.boardSide.leftBattlefield.setScore(4);
      expect(evaluate()).toBe(0);
    });
  });

  describe('Field of Broken Blades', () => {
    it('readies only the first minion to attack and destroy an enemy here', async () => {
      const session = await start('field-of-broken-blades');
      const attackers = [
        await add(session, player, sturdy.id, LEFT, 0),
        await add(session, player, sturdy.id, LEFT, 1)
      ];
      const targets = [
        await add(session, opponent, fragile.id, LEFT, 0),
        await add(session, opponent, fragile.id, LEFT, 1)
      ];

      await attack(session, attackers[0], targets[0]);
      await vi.waitFor(() =>
        expect(targets[0].location).toBe(CARD_LOCATIONS.DISCARD_PILE)
      );
      expect(attackers[0].isExhausted).toBe(false);

      await attack(session, attackers[1], targets[1]);
      await vi.waitFor(() =>
        expect(targets[1].location).toBe(CARD_LOCATIONS.DISCARD_PILE)
      );
      expect(attackers[1].isExhausted).toBe(true);
    });

    it('does nothing when the target survives, or on the other battlefield', async () => {
      const session = await start('field-of-broken-blades');
      const here = await add(session, player, sturdy.id, LEFT);
      const elsewhere = await add(session, player, sturdy.id, RIGHT);
      const survivor = await add(session, opponent, sturdy.id, LEFT);
      const target = await add(session, opponent, fragile.id, RIGHT);

      await attack(session, here, survivor);
      await vi.waitFor(() => expect(survivor.remainingHp).toBe(3));
      expect(here.isExhausted).toBe(true);

      await attack(session, elsewhere, target);
      await vi.waitFor(() => expect(target.location).toBe(CARD_LOCATIONS.DISCARD_PILE));
      expect(elsewhere.isExhausted).toBe(true);
    });
  });

  it('Aymara Oasis heals minions here at the end of the turn', async () => {
    const session = await start('aymara-oasis');
    const here = await add(session, player, sturdy.id, LEFT);
    const elsewhere = await add(session, player, sturdy.id, RIGHT);
    for (const minion of [here, elsewhere]) {
      await minion.takeDamage(minion, new AbilityDamage(3));
    }

    await endTurn(session);

    expect(here.remainingHp).toBe(3);
    expect(elsewhere.remainingHp).toBe(1);
  });

  describe('The Solitary Spire', () => {
    const statsOf = (minion: MinionCard) => [
      minion.commandment,
      minion.atk,
      minion.maxHp
    ];

    it('buffs a minion while its player has no other minion here', async () => {
      const session = await start('the-solitary-spire');
      const lone = await add(session, player, sturdy.id, LEFT, 0);
      const enemy = await add(session, opponent, sturdy.id, LEFT, 0);
      await refreshAuras(lone);
      expect(statsOf(lone)).toEqual([2, 3, 6]);
      expect(statsOf(enemy)).toEqual([2, 3, 6]);

      const second = await add(session, player, sturdy.id, LEFT, 1);
      await refreshAuras(second);
      expect(statsOf(lone)).toEqual([0, 1, 4]);
      expect(statsOf(second)).toEqual([0, 1, 4]);
      expect(statsOf(enemy)).toEqual([2, 3, 6]);

      await second.destroy(second);
      expect(statsOf(lone)).toEqual([2, 3, 6]);
    });

    it('makes the AI expect the buff only where the minion would be alone', async () => {
      const session = await start('the-solitary-spire');
      const owner = session.getPlayer(player);
      const inHand = (await session.addCardToHand(player, sturdy.id)) as MinionCard;

      expect(getCommandmentAt(session.game, owner, inHand, LEFT)).toBe(2);
      expect(getCommandmentAt(session.game, owner, inHand, RIGHT)).toBe(0);
      await add(session, player, sturdy.id, LEFT);
      expect(getCommandmentAt(session.game, owner, inHand, LEFT)).toBe(0);
    });
  });

  describe('Shrine of the Fallen', () => {
    it('makes the player losing this battlefield reserve a card', async () => {
      const session = await start('shrine-of-the-fallen');
      const reserved: string[] = [];
      session.game.on('card.after_change_location', event => {
        if (event.data.to === CARD_LOCATIONS.RESERVE) {
          reserved.push(event.data.card.player.id);
        }
      });
      // the opponent wins here, and the player wins the other battlefield
      session.getPlayer(opponent).boardSide.leftBattlefield.setScore(1);
      session.getPlayer(player).boardSide.rightBattlefield.setScore(1);

      await endTurn(session);

      expect(reserved).toEqual([player]);
    });

    it('does nothing on a tie', async () => {
      const session = await start('shrine-of-the-fallen');
      const reserve = vi.spyOn(session.getPlayer(player).cardManager, 'drawIntoReserve');
      await endTurn(session);

      expect(reserve).not.toHaveBeenCalled();
    });
  });

  describe('Whistling Woods', () => {
    it("moves the player's first attacker here to their base, once per turn", async () => {
      const session = await start('whistling-woods');
      const first = await add(session, player, sturdy.id, LEFT, 0);
      const second = await add(session, player, sturdy.id, LEFT, 1);
      const target = await add(session, opponent, scorer.id, LEFT, 0);
      await refreshAuras(first);

      await attack(session, first, target);
      expect(first.location).toBe(CARD_LOCATIONS.BASE);

      await attack(session, second, target);
      expect(second.isExhausted).toBe(true);
      expect(second.location).toBe(LEFT);

      // the location rotates to the other battlefield
      await endTurn(session);
      const third = await add(session, player, sturdy.id, RIGHT, 0);
      const otherTarget = await add(session, opponent, sturdy.id, RIGHT, 0);
      await attack(session, third, otherTarget);
      expect(third.location).toBe(CARD_LOCATIONS.BASE);
    });

    it('counts each player separately', async () => {
      const session = await start('whistling-woods');
      const mine = await add(session, player, sturdy.id, LEFT, 0);
      const target = await add(session, player, sturdy.id, LEFT, 1);
      const theirs = await add(session, opponent, sturdy.id, LEFT, 0);
      await refreshAuras(mine);

      await attack(session, mine, theirs);
      await attack(session, theirs, target);

      expect(mine.location).toBe(CARD_LOCATIONS.BASE);
      expect(theirs.location).toBe(CARD_LOCATIONS.BASE);
    });

    it('is not used up by an attacker without room in its base', async () => {
      const session = await start('whistling-woods');
      const inBase: MinionCard[] = [];
      for (let i = 0; i < 6; i++) {
        inBase.push(
          (await session.addMinionToBoard(player, sturdy.id, 'base', i)) as MinionCard
        );
      }
      const first = await add(session, player, sturdy.id, LEFT, 0);
      const second = await add(session, player, sturdy.id, LEFT, 1);
      const target = await add(session, opponent, scorer.id, LEFT, 0);
      await refreshAuras(first);

      await attack(session, first, target);
      expect(first.location).toBe(LEFT);

      await inBase[0].destroy(inBase[0]);
      await attack(session, second, target);
      expect(second.location).toBe(CARD_LOCATIONS.BASE);
    });
  });

  describe('Obsidian Woods', () => {
    const addToBase = (session: TestSession, playerId: TestPlayerId, index: number) =>
      session.addMinionToBoard(playerId, sturdy.id, 'base', index) as Promise<MinionCard>;

    const move = async (
      session: TestSession,
      minion: MinionCard,
      zone: BattlefieldZone,
      index: number
    ) => {
      const playerId = minion.player.id as TestPlayerId;
      await giveInitiativeTo(session, playerId);
      await session.move(playerId, minion.id, zone, index);
      expect(minion.location).toBe(zone);
    };

    it("exhausts the player's first minion moving here, once per turn", async () => {
      const session = await start('obsidian-woods');
      const minions: MinionCard[] = [];
      for (let i = 0; i < 3; i++) minions.push(await addToBase(session, player, i));
      const [first, second, third] = minions;

      await move(session, first, LEFT, 0);
      await move(session, second, LEFT, 1);
      expect(first.isExhausted).toBe(true);
      expect(second.isExhausted).toBe(false);

      // the location rotates to the other battlefield
      await endTurn(session);
      await move(session, third, RIGHT, 0);
      expect(third.isExhausted).toBe(true);
    });

    it('counts each player separately', async () => {
      const session = await start('obsidian-woods');
      const mine = await addToBase(session, player, 0);
      const theirs = await addToBase(session, opponent, 0);

      await move(session, mine, LEFT, 0);
      await move(session, theirs, LEFT, 0);

      expect(mine.isExhausted).toBe(true);
      expect(theirs.isExhausted).toBe(true);
    });

    it('is not used up by a minion that is already exhausted', async () => {
      const session = await start('obsidian-woods');
      const exhausted = await addToBase(session, player, 0);
      const ready = await addToBase(session, player, 1);
      await exhausted.exhaust();

      await exhausted.moveToSpace(session.getBoardSpace(player, LEFT, 0));
      await move(session, ready, LEFT, 1);

      expect(ready.isExhausted).toBe(true);
    });

    it('only discourages the AI from moving here while it can still exhaust', async () => {
      const session = await start('obsidian-woods');
      const first = await addToBase(session, player, 0);
      const second = await addToBase(session, player, 1);
      await refreshAuras(first);
      const evaluateMove = () =>
        session.game.aiEvaluation.evaluate('move', 100, {
          player: second.player,
          minion: second,
          space: session.getBoardSpace(player, LEFT, 1)
        });

      expect(evaluateMove()).toBeLessThan(0);
      await move(session, first, LEFT, 0);
      expect(evaluateMove()).toBe(100);
    });
  });
});
