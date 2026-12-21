import { waitFor } from '@game/shared';
import { afterEach, describe, expect, it } from 'vitest';
import { CARD_LOCATIONS } from '../../src/card/card.enums';
import { GAME_PHASES } from '../../src/game/game.enums';
import { GAME_EVENTS } from '../../src/game/game.events';
import { isMinion } from '../../src/card/card-utils';
import type { AnyCard } from '../../src/card/entities/card.entity';
import type { MinionCard } from '../../src/card/entities/minion.entity';
import { Modifier } from '../../src/modifier/modifier.entity';
import {
  CardInDeckAuraModifierMixin,
  CardInHandAuraModifierMixin,
  CardOnBoardAuraModifierMixin
} from '../../src/modifier/mixins/aura.mixin';
import { SimpleStatsBuffModifier } from '../../src/modifier/modifiers/simple-stats-modifier';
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

  describe('limited to the cards of a zone', () => {
    const TEST_BUFF = 'test-aura-buff';

    type AuraMixin =
      | typeof CardOnBoardAuraModifierMixin
      | typeof CardInHandAuraModifierMixin
      | typeof CardInDeckAuraModifierMixin;

    // gives a buff to every minion of the zone of the mixin, but its source.
    // An aura is checked at each event: the tests act once after adding it, so that it is given
    const addAura = async (session: TestSession, Mixin: AuraMixin) => {
      const { game } = session;
      const source = await session.addMinionToBoard(p1, filler.id, BASE, 0);
      const lost: AnyCard[] = [];
      await source.modifiers.add(
        new Modifier<MinionCard>('test-aura', game, source, {
          mixins: [
            new Mixin<AnyCard>(game, source, {
              isElligible: candidate => isMinion(candidate) && !candidate.equals(source),
              getModifiers: () => [
                new SimpleStatsBuffModifier(TEST_BUFF, game, source, {
                  atk: 5,
                  cmd: 0,
                  hp: 0
                })
              ],
              onLoseAura: candidate => lost.push(candidate)
            })
          ]
        })
      );
      return { source, lost };
    };

    it('is lost by a minion leaving the board', async () => {
      const session = await start();
      const minion = await session.addMinionToBoard(p1, filler.id, BASE, 1);
      const { lost } = await addAura(session, CardOnBoardAuraModifierMixin);
      await minion.move(LEFT_BATTLEFIELD, 0);
      expect(minion.modifiers.has(TEST_BUFF)).toBe(true);

      await minion.addToHand();

      expect(minion.location).toBe(CARD_LOCATIONS.HAND);
      expect(minion.modifiers.has(TEST_BUFF)).toBe(false);
      expect(lost).toEqual([minion]);
    });

    it('is gained again by a minion coming back to the board', async () => {
      const session = await start();
      const minion = await session.addMinionToBoard(p1, filler.id, BASE, 1);
      await addAura(session, CardOnBoardAuraModifierMixin);
      await minion.move(LEFT_BATTLEFIELD, 0);
      await minion.addToHand();

      minion.removeFromCurrentLocation();
      session.getBoardSpace(p1, LEFT_BATTLEFIELD, 0).placeCard(minion);
      // placed without any event: passing checks the aura
      await session.pass(session.game.turnSystem.initiativePlayer.id as typeof p1);

      expect(minion.modifiers.has(TEST_BUFF)).toBe(true);
    });

    it('is lost by a card leaving the hand', async () => {
      const session = await start();
      const card = await session.addCardToHand(p1, filler.id);
      const { lost } = await addAura(session, CardInHandAuraModifierMixin);
      await session.addCardToHand(p1, filler.id);
      expect(card.modifiers.has(TEST_BUFF)).toBe(true);

      await card.sendToDiscardPile();

      expect(card.modifiers.has(TEST_BUFF)).toBe(false);
      expect(lost).toEqual([card]);
    });

    it('is lost by a card drawn from the deck, and kept by the others', async () => {
      const session = await start();
      const { cardManager } = session.player1;
      await addAura(session, CardInDeckAuraModifierMixin);
      await session.addCardToHand(p1, filler.id);
      const deck = [...cardManager.mainDeck.cards];
      expect(deck.every(card => card.modifiers.has(TEST_BUFF))).toBe(true);

      const [drawn] = await cardManager.draw(1);

      expect(drawn.modifiers.has(TEST_BUFF)).toBe(false);
      expect(
        deck.filter(card => card !== drawn).every(card => card.modifiers.has(TEST_BUFF))
      ).toBe(true);
    });
  });
});
