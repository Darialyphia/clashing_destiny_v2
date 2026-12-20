import { afterEach, describe, expect, it } from 'vitest';
import {
  evaluateDestroy,
  evaluateMinionThreatOnBoard,
  evaluateMinionValueInHand,
  evaluateWastedEffect
} from '../../src/ai/evaluation';
import { defaultAIMinion } from '../../src/ai/hint-personas';
import { getOwnerBestValue, onDestroyedEvaluation } from '../../src/ai/minion-traits';
import { OnDeathModifier } from '../../src/modifier/modifiers/on-death.modifier';
import { CARD_LOCATIONS } from '../../src/card/card.enums';
import type { MinionCard } from '../../src/card/entities/minion.entity';
import { GAME_PHASES } from '../../src/game/game.enums';
import { deckOf, makeTestMinion } from '../helpers/test-cards';
import { TEST_PLAYER_IDS, TestSession, type TestPlayerId } from '../helpers/test-session';

const p1 = TEST_PLAYER_IDS.player1;
const p2 = TEST_PLAYER_IDS.player2;
const BASE = CARD_LOCATIONS.BASE;
const LEFT = CARD_LOCATIONS.LEFT_BATTLEFIELD;

// 1 atk, 4 hp, 0 commandment
const sturdy = makeTestMinion({ id: 'test-sturdy', manaSupply: 2, maxHp: 4 });
// 1 atk, 1 hp, 0 commandment
const frail = makeTestMinion({ id: 'test-frail', manaSupply: 2, maxHp: 1 });
// On Destroyed: destroy an enemy minion, so its evaluation evaluates destroying others
const vengeful = makeTestMinion({
  id: 'test-vengeful',
  manaSupply: 2,
  async onInit(game, card) {
    const minion = card as MinionCard;
    await minion.modifiers.add(
      new OnDeathModifier<MinionCard>(game, minion, {
        mixins: [
          onDestroyedEvaluation(game, minion, player =>
            getOwnerBestValue(
              minion,
              player,
              minion.player.opponent.minions.map(enemy =>
                evaluateDestroy(game, player, enemy)
              )
            )
          )
        ],
        async handler() {}
      })
    );
  }
});

const isMainPhase = (snapshot: any) =>
  snapshot.kind === 'state' && snapshot.state.phase.state === GAME_PHASES.MAIN;

describe('Minion traits', () => {
  const sessions: TestSession[] = [];

  afterEach(() => {
    for (const session of sessions.splice(0)) session.shutdown();
  });

  const start = async () => {
    const session = await TestSession.builder()
      .withBlueprints(sturdy, frail, vengeful)
      .withConfig({ SHOULD_PAY_MANA: false })
      .withPlayer1Deck(deckOf(sturdy.id, 10))
      .withPlayer2Deck(deckOf(sturdy.id, 10))
      .build();
    sessions.push(session);
    await session.waitForSnapshot(isMainPhase);
    return session;
  };

  const add = (
    session: TestSession,
    playerId: TestPlayerId,
    blueprintId: string,
    zone: typeof BASE | typeof LEFT,
    index: number
  ) =>
    session.addMinionToBoard(playerId, blueprintId, zone, index) as Promise<MinionCard>;

  const space = (
    session: TestSession,
    playerId: TestPlayerId,
    zone: string,
    index: number
  ) => session.getBoardSpace(playerId, zone as any, index);

  it('a minion in hand is worth its stats', async () => {
    const session = await start();
    const minion = await session.addCardToHand<MinionCard>(p1, sturdy.id);

    expect(evaluateMinionValueInHand(session.game, minion)).toBeGreaterThan(0);
  });

  it('On Enter with a target: worth more with a target for the effect', async () => {
    const session = await start();
    const paddo = await session.addCardToHand<MinionCard>(p1, 'paddo');
    const withoutTarget = paddo.blueprint.aiHints.shouldPlay(session.game, paddo);

    await add(session, p2, frail.id, BASE, 0);
    expect(paddo.blueprint.aiHints.shouldPlay(session.game, paddo)).toBeGreaterThan(
      withoutTarget
    );
  });

  it('On Enter wasted: worth less than the minion alone, by the share of its cost paid for the effect', async () => {
    const session = await start();
    const devourer = await session.addCardToHand<MinionCard>(p1, 'arcane-devourer');
    const shouldPlay = () =>
      devourer.blueprint.aiHints.shouldPlay(session.game, devourer);

    expect(evaluateWastedEffect(devourer)).toBeGreaterThan(0);
    expect(shouldPlay()).toBe(
      evaluateMinionValueInHand(session.game, devourer) - evaluateWastedEffect(devourer)
    );

    // a cheap ally to destroy: the effect is worth it again
    await add(session, p1, frail.id, BASE, 0);
    expect(shouldPlay()).toBeGreaterThan(
      evaluateMinionValueInHand(session.game, devourer)
    );
  });

  it('Channel: scoring while ready gives up the Channel, not once exhausted', async () => {
    const session = await start();
    const watcher = await add(session, p1, 'fate-watcher', LEFT, 0);
    const shouldScore = () =>
      watcher.blueprint.aiHints.shouldScore(session.game, watcher);

    expect(shouldScore()).toBeLessThan(
      defaultAIMinion.shouldScore(session.game, watcher)
    );

    await watcher.exhaust();
    expect(shouldScore()).toBe(defaultAIMinion.shouldScore(session.game, watcher));
  });

  it('Channel restricted to battlefields: moving there gains it', async () => {
    const session = await start();
    const aethermaster = await add(session, p1, 'aethermaster', BASE, 0);
    const destination = space(session, p1, LEFT, 0);

    expect(
      aethermaster.blueprint.aiHints.shouldMove(session.game, aethermaster, destination)
    ).toBeGreaterThan(
      defaultAIMinion.shouldMove(session.game, aethermaster, destination)
    );
  });

  it('On Engage: only worth its effect with an enemy in front', async () => {
    const session = await start();
    const blades = await add(session, p1, 'dancing-blades', BASE, 0);
    await add(session, p2, frail.id, LEFT, 0);
    const shouldMove = (index: number) => {
      const destination = space(session, p1, LEFT, index);
      return (
        blades.blueprint.aiHints.shouldMove(session.game, blades, destination) -
        defaultAIMinion.shouldMove(session.game, blades, destination)
      );
    };

    expect(shouldMove(0)).toBeGreaterThan(0);
    expect(shouldMove(1)).toBe(0);
  });

  it('Zeal: scoring that reaches the threshold is worth the Zeal effect', async () => {
    const session = await start();
    // Zeal 2, 2 commandment
    const adept = await add(session, p1, 'windblade-adept', LEFT, 0);
    const bonus = () =>
      adept.blueprint.aiHints.shouldScore(session.game, adept) -
      defaultAIMinion.shouldScore(session.game, adept);

    expect(bonus()).toBeGreaterThan(0);

    await session.player1.boardSide.leftBattlefield.gainScore(2);
    expect(bonus()).toBe(0);
  });

  it('stat aura: moving brings the aura to the allies at the destination', async () => {
    const session = await start();
    const zir = await add(session, p1, 'grandmaster-zir', BASE, 0);
    const destination = space(session, p1, LEFT, 1);
    const bonus = () =>
      zir.blueprint.aiHints.shouldMove(session.game, zir, destination) -
      defaultAIMinion.shouldMove(session.game, zir, destination);

    expect(bonus()).toBe(0);

    await add(session, p1, sturdy.id, LEFT, 0);
    expect(bonus()).toBeGreaterThan(0);
  });

  it('On Kill: an attack that destroys its target is worth the effect', async () => {
    const session = await start();
    const devourer = await add(session, p1, 'mirkblood-devourer', LEFT, 0);
    const target = await add(session, p2, frail.id, LEFT, 0);

    expect(
      devourer.blueprint.aiHints.shouldAttack(session.game, devourer, target)
    ).toBeGreaterThan(defaultAIMinion.shouldAttack(session.game, devourer, target));
  });

  it('On Destroyed: destroying the minion is worth less to its opponent', async () => {
    const session = await start();
    const jaxi = await add(session, p1, 'jaxi', LEFT, 0);

    expect(evaluateDestroy(session.game, session.player2, jaxi)).toBeLessThan(
      evaluateMinionThreatOnBoard(session.game, jaxi)
    );
  });

  it('On Destroyed effects destroying minions do not evaluate each other forever', async () => {
    const session = await start();
    const ally = await add(session, p1, vengeful.id, LEFT, 0);
    const enemy = await add(session, p2, vengeful.id, LEFT, 0);

    expect(Number.isFinite(evaluateDestroy(session.game, session.player1, enemy))).toBe(
      true
    );
    expect(Number.isFinite(evaluateDestroy(session.game, session.player2, ally))).toBe(
      true
    );
  });
});
