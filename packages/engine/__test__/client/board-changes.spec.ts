import { afterEach, describe, expect, it, vi } from 'vitest';
import { CARD_LOCATIONS } from '../../src/card/card.enums';
import type { MinionCard } from '../../src/card/entities/minion.entity';
import { KEYWORDS } from '../../src/card/card-keywords';
import { GameClient } from '../../src/client/client';
import { FX_EVENTS } from '../../src/client/controllers/fx-controller';
import type { CardViewModel } from '../../src/client/view-models/card.model';
import { GAME_PHASES } from '../../src/game/game.enums';
import { ShieldModifier } from '../../src/modifier/modifiers/shield.modifier';
import { SimpleAttackBuffModifier } from '../../src/modifier/modifiers/simple-attack-buff.modifier';
import type { SerializedPlayer } from '../../src/player/player.entity';
import { AbilityDamage } from '../../src/utils/damage';
import { deckOf, makeTestMinion } from '../helpers/test-cards';
import { TEST_PLAYER_IDS, TestSession, type TestPlayerId } from '../helpers/test-session';

const p1 = TEST_PLAYER_IDS.player1;
const p2 = TEST_PLAYER_IDS.player2;
const LEFT = CARD_LOCATIONS.LEFT_BATTLEFIELD;

const filler = makeTestMinion({ id: 'test-filler', manaSupply: 2 });
const fighter = {
  ...makeTestMinion({ id: 'test-fighter', manaSupply: 1, maxHp: 20 }),
  atk: 3
};
// hurt and strengthened by the action that summons it, once it is on the board
const recruit = makeTestMinion({ id: 'test-recruit', manaSupply: 1, maxHp: 5 });

const isMainPhase = (snapshot: any) =>
  snapshot.kind === 'state' && snapshot.state.phase.state === GAME_PHASES.MAIN;

/**
 * a snapshot holds the state once all its events happened: these check what the client shows in between
 */
describe('board changes shown as events play', () => {
  const sessions: TestSession[] = [];

  afterEach(() => {
    for (const session of sessions.splice(0)) session.shutdown();
  });

  const setup = async (viewer: TestPlayerId = p1) => {
    const session = await TestSession.builder()
      .withBlueprints(filler, fighter, recruit)
      .withConfig({ SHOULD_PAY_MANA: false })
      .withPlayer1Deck(deckOf(filler.id, 10))
      .withPlayer2Deck(deckOf(filler.id, 10))
      .build();
    sessions.push(session);
    await session.waitForSnapshot(isMainPhase);

    const createClient = async () => {
      const { game } = session;
      await game.snapshotSystem.takeSnapshot();
      const getFullState = () => ({
        snapshot: game.snapshotSystem.getLatestSnapshotForPlayer(viewer),
        history: []
      });
      const resync = vi.fn(async () => getFullState());
      const client = new GameClient({
        networkAdapter: {
          dispatch: () => {},
          subscribe: cb => {
            game.subscribeForPlayer(viewer, cb);
          },
          resync
        },
        fxAdapter: { onDeclarePlayCard: () => {}, onCancelPlayCard: () => {} },
        gameType: 'local',
        playerId: viewer,
        isSpectator: false
      });
      await client.initialize(getFullState().snapshot);
      const shown = (minion: MinionCard) =>
        client.state.entities[minion.id] as CardViewModel;
      const catchUp = () =>
        vi.waitFor(() => {
          expect(client.nextSnapshotId - 1).toBe(getFullState().snapshot.id);
          expect(client.isPlayingFx).toBe(false);
        });
      return { client, resync, shown, catchUp };
    };

    return { session, createClient };
  };

  const attack = async (
    session: TestSession,
    attacker: MinionCard,
    target: MinionCard
  ) => {
    const current = session.game.turnSystem.initiativePlayer;
    if (!current.equals(attacker.player)) await session.pass(current.id as TestPlayerId);
    await session.dispatch({
      type: 'declareAttack',
      payload: {
        playerId: attacker.player.id,
        attackerId: attacker.id,
        targetId: target.id
      }
    });
  };

  it.each([p1, p2])(
    'shows %s a debuff that is over before the snapshot',
    async viewer => {
      const { session, createClient } = await setup(viewer);
      const kitsune = await session.addMinionToBoard(p1, 'kitsune-duelist', LEFT, 0);
      const enemy = await session.addMinionToBoard(p2, fighter.id, LEFT, 0);
      const { client, resync, shown, catchUp } = await createClient();

      const strikes: Array<{ striker: string; enemyAtk: number; debuffs: string[] }> = [];
      client.fx.on(FX_EVENTS.CARD_BEFORE_DEAL_COMBAT_DAMAGE, event => {
        strikes.push({
          striker: event.card,
          enemyAtk: shown(enemy).atk!,
          debuffs: shown(enemy)
            .modifiers.map(modifier => modifier.modifierType)
            .filter(type => type === 'kitsune-duelist-debuff')
        });
      });
      await attack(session, kitsune, enemy);
      await catchUp();

      const debuffs = ['kitsune-duelist-debuff'];
      expect(strikes).toEqual([
        { striker: kitsune.id, enemyAtk: 1, debuffs },
        { striker: enemy.id, enemyAtk: 1, debuffs }
      ]);
      expect(shown(enemy).atk).toBe(3);
      expect(shown(enemy).modifiers).toEqual([]);
      expect(resync).not.toHaveBeenCalled();
    }
  );

  it('tells a minion summoned by an effect from a played one', async () => {
    const { session, createClient } = await setup();
    const { client, catchUp } = await createClient();
    const summons: Array<[string, boolean]> = [];
    client.fx.on(FX_EVENTS.MINION_SUMMONED, event => {
      summons.push([event.card.id, event.isPlayed]);
    });

    const generate = () => session.player1.generateCard<MinionCard>(filler.id, false);
    const [played, summoned] = [await generate(), await generate()];
    await played.playAt(session.getBoardSpace(p1, 'base', 0));
    await summoned.playImmediatelyAt(session.getBoardSpace(p1, 'base', 1), {
      shouldExhaust: false
    });
    await session.game.snapshotSystem.takeSnapshot();
    await catchUp();

    expect(summons).toEqual([
      [played.id, true],
      [summoned.id, false]
    ]);
  });

  it('hides a card returned to hand once it has left the board', async () => {
    const { session, createClient } = await setup(p1);
    const enemy = await session.addMinionToBoard(p2, fighter.id, LEFT, 0);
    await enemy.reveal();
    const { client, resync, shown, catchUp } = await createClient();
    const slot = () =>
      (client.state.entities[p2].serialize() as SerializedPlayer).hand.find(
        card => card.cardId === enemy.id
      );
    expect(shown(enemy).isRevealed).toBe(true);

    const whileReturning: boolean[] = [];
    client.fx.on(FX_EVENTS.CARD_AFTER_CHANGE_LOCATION, () => {
      whileReturning.push(shown(enemy).isRevealed);
    });
    await enemy.addToHand();
    await session.game.snapshotSystem.takeSnapshot();
    await catchUp();

    expect(enemy.isRevealed).toBe(false);
    expect(whileReturning).toEqual([true]);
    expect(slot()).toMatchObject({ isRevealed: false });
    expect(shown(enemy)?.isRevealed ?? false).toBe(false);
    expect(resync).not.toHaveBeenCalled();
  });

  it('shows hp and exhaustion when they change', async () => {
    const { session, createClient } = await setup();
    const ally = await session.addMinionToBoard(p1, fighter.id, LEFT, 0);
    const enemy = await session.addMinionToBoard(p2, fighter.id, LEFT, 0);
    const { client, resync, shown, catchUp } = await createClient();

    const hits: Array<[string, number]> = [];
    client.fx.on(FX_EVENTS.CARD_AFTER_TAKE_DAMAGE, event => {
      const { id } = event.card;
      hits.push([id, shown(id === ally.id ? ally : enemy).hp!]);
    });
    const exhausted: boolean[] = [];
    client.fx.on(FX_EVENTS.BEFORE_RESOLVE_COMBAT, () => {
      exhausted.push(shown(ally).isExhausted);
    });
    client.fx.on(FX_EVENTS.AFTER_RESOLVE_COMBAT, () => {
      exhausted.push(shown(ally).isExhausted);
    });
    await attack(session, ally, enemy);
    await catchUp();

    expect(hits).toEqual([
      [enemy.id, 17],
      [ally.id, 17]
    ]);
    expect(exhausted).toEqual([false, true]);
    expect(resync).not.toHaveBeenCalled();
  });

  it('shows a modifier until it is lost', async () => {
    const { session, createClient } = await setup();
    const { game } = session;
    const ally = await session.addMinionToBoard(p1, fighter.id, LEFT, 0);
    const { client, resync, shown, catchUp } = await createClient();

    const hasShield = () =>
      shown(ally).modifiers.some(
        modifier => modifier.modifierType === KEYWORDS.SHIELD.id
      );
    const shields: boolean[] = [];
    client.fx.on(FX_EVENTS.CARD_BEFORE_TAKE_DAMAGE, () => {
      shields.push(hasShield());
    });
    // all of it in a single snapshot
    await ally.takeDamage(ally, new AbilityDamage(1));
    await ally.modifiers.add(new ShieldModifier(game, ally, {}));
    await ally.takeDamage(ally, new AbilityDamage(1));
    await ally.takeDamage(ally, new AbilityDamage(1));
    await game.snapshotSystem.takeSnapshot();
    await catchUp();

    expect(shields).toEqual([false, true, false]);
    expect(hasShield()).toBe(false);
    expect(resync).not.toHaveBeenCalled();
  });

  it.each([p1, p2])(
    'shows %s a summoned minion as it was when summoned',
    async viewer => {
      const { session, createClient } = await setup(viewer);
      const { game } = session;
      const { client, resync, catchUp } = await createClient();

      const read = (id: string) => {
        const card = client.state.entities[id] as CardViewModel;
        return { atk: card.atk, hp: card.hp, modifiers: card.modifiers.length };
      };
      let summoned: ReturnType<typeof read> | undefined;
      client.fx.on(FX_EVENTS.MINION_SUMMONED, event => {
        summoned = read(event.card.id);
      });
      const minion = await session.player1.generateCard<MinionCard>(recruit.id, false);
      await minion.playImmediatelyAt(session.getBoardSpace(p1, LEFT, 0), {
        shouldExhaust: false
      });
      await minion.takeDamage(minion, new AbilityDamage(2));
      await minion.modifiers.add(
        new SimpleAttackBuffModifier('test-buff', game, minion, { amount: 2 })
      );
      await game.snapshotSystem.takeSnapshot();
      await catchUp();

      expect(summoned).toEqual({ atk: 1, hp: 5, modifiers: 0 });
      expect(read(minion.id)).toEqual({ atk: 3, hp: 3, modifiers: 1 });
      expect(resync).not.toHaveBeenCalled();
    }
  );

  it('sends nothing about cards that are not on the board', async () => {
    const { session } = await setup();
    const hidden = await session.addCardToHand(p2, filler.id);
    await session.game.snapshotSystem.takeSnapshot();

    const events = session.game.snapshotSystem.getEventLogForPlayer(p1);
    const ids = events.flatMap(event => [
      ...Object.keys(event.changes?.minions ?? {}),
      ...(event.changes?.modifiers ?? []).map(modifier => modifier.target)
    ]);
    expect(ids).not.toContain(hidden.id);
  });
});
