import { waitFor } from '@game/shared';
import { afterEach, describe, expect, it } from 'vitest';
import { CARD_LOCATIONS } from '../../src/card/card.enums';
import { GAME_PHASES } from '../../src/game/game.enums';
import { GAME_EVENTS } from '../../src/game/game.events';
import { deckOf, makeTestMinion } from '../helpers/test-cards';
import { TEST_PLAYER_IDS, TestSession } from '../helpers/test-session';

const p1 = TEST_PLAYER_IDS.player1;
const p2 = TEST_PLAYER_IDS.player2;
const { BASE, LEFT_BATTLEFIELD } = CARD_LOCATIONS;
const BUFF = 'grandmaster-zir-buff';
const TRAPPED = 'starfire-scarab-trapped';

const filler = makeTestMinion({ id: 'test-filler', manaSupply: 2, atk: 1, maxHp: 4 });

describe('auras', () => {
  const sessions: TestSession[] = [];

  afterEach(() => {
    for (const session of sessions.splice(0)) session.shutdown();
  });

  const start = async () => {
    const session = await TestSession.builder()
      .withBlueprints(filler)
      .withPlayer1Deck(deckOf(filler.id, 10))
      .withPlayer2Deck(deckOf(filler.id, 10))
      .build();
    sessions.push(session);
    await session.waitForSnapshot(
      snapshot =>
        snapshot.kind === 'state' && snapshot.state.phase.state === GAME_PHASES.MAIN
    );
    return session;
  };

  it('buffs the allies on the same battlefield', async () => {
    const session = await start();
    const ally = await session.addMinionToBoard(p1, filler.id, LEFT_BATTLEFIELD, 0);
    const zir = await session.addMinionToBoard(p1, 'grandmaster-zir', BASE, 0);
    await zir.move(LEFT_BATTLEFIELD, 1);

    expect(ally.atk).toBe(3);
  });

  it.each([
    { name: 'first', leaving: 0 },
    { name: 'last', leaving: 1 }
  ])(
    'only takes back its own buff when the $name of two copies leaves',
    async ({ leaving }) => {
      const session = await start();
      const ally = await session.addMinionToBoard(p1, filler.id, LEFT_BATTLEFIELD, 0);
      const zirs = [
        await session.addMinionToBoard(p1, 'grandmaster-zir', BASE, 0),
        await session.addMinionToBoard(p1, 'grandmaster-zir', BASE, 1)
      ];
      await zirs[0].move(LEFT_BATTLEFIELD, 1);
      await zirs[1].move(LEFT_BATTLEFIELD, 2);
      expect(ally.atk).toBe(5);

      await zirs[leaving].move(BASE, leaving);
      await waitFor(50);
      expect(ally.atk).toBe(3);

      await zirs[1 - leaving].move(BASE, 1 - leaving);
      await waitFor(50);
      expect(ally.atk).toBe(1);
      expect(ally.modifiers.has(BUFF)).toBe(false);
    }
  );

  it('gives nothing when it ends while it is being added to the buff of a copy', async () => {
    const session = await start();
    const ally = await session.addMinionToBoard(p1, filler.id, LEFT_BATTLEFIELD, 0);
    const first = await session.addMinionToBoard(p1, 'grandmaster-zir', BASE, 0);
    const second = await session.addMinionToBoard(p1, 'grandmaster-zir', BASE, 1);
    await first.move(LEFT_BATTLEFIELD, 1);
    let hasLeft = false;
    session.game.on(GAME_EVENTS.MODIFIER_BEFORE_REAPPLIED, async ({ data }) => {
      if (data.modifierType !== BUFF || !data.target.equals(ally) || hasLeft) return;
      hasLeft = true;
      await second.move(BASE, 1);
    });
    await second.move(LEFT_BATTLEFIELD, 2);
    await waitFor(50);

    expect(hasLeft).toBe(true);
    expect(second.location).toBe(BASE);
    expect(ally.atk).toBe(3);
  });

  it('gives nothing when it ends while it is being applied', async () => {
    const session = await start();
    const allies = [
      await session.addMinionToBoard(p1, filler.id, LEFT_BATTLEFIELD, 0),
      await session.addMinionToBoard(p1, filler.id, LEFT_BATTLEFIELD, 1)
    ];
    const zir = await session.addMinionToBoard(p1, 'grandmaster-zir', BASE, 0);
    let hasLeft = false;
    session.game.on(GAME_EVENTS.MODIFIER_BEFORE_APPLIED, async ({ data }) => {
      if (data.modifierType !== BUFF || hasLeft) return;
      hasLeft = true;
      await zir.move(BASE, 0);
    });
    await zir.move(LEFT_BATTLEFIELD, 2);

    expect(zir.location).toBe(BASE);
    expect(hasLeft).toBe(true);
    expect(allies.map(ally => ally.atk)).toEqual([1, 1]);
    expect(allies.some(ally => ally.modifiers.has(BUFF))).toBe(false);
    // the snapshot contains the event of the buff that was not applied
    await expect(session.game.snapshotSystem.takeSnapshot()).resolves.not.toThrow();
  });

  it('is kept when it is gained again while it is being removed', async () => {
    const session = await start();
    const enemies = [
      await session.addMinionToBoard(p2, filler.id, LEFT_BATTLEFIELD, 0),
      await session.addMinionToBoard(p2, filler.id, LEFT_BATTLEFIELD, 1)
    ];
    const scarab = await session.addMinionToBoard(p1, 'starfire-scarab', BASE, 0);
    await scarab.move(LEFT_BATTLEFIELD, 2);

    let removals = 0;
    session.game.on(GAME_EVENTS.MODIFIER_BEFORE_REMOVED, async ({ data }) => {
      if (data.modifierType !== TRAPPED) return;
      removals++;
      // it used to never end
      if (removals > 20) throw new Error('The aura is removed in a loop');
      if (removals === 1) await scarab.move(LEFT_BATTLEFIELD, 2);
    });
    await scarab.move(BASE, 0);
    // the move does not wait for the aura to be fully removed
    await waitFor(50);

    expect(scarab.location).toBe(LEFT_BATTLEFIELD);
    expect(removals).toBe(2);
    expect(enemies.map(enemy => enemy.modifiers.has(TRAPPED))).toEqual([true, true]);
  });
});
