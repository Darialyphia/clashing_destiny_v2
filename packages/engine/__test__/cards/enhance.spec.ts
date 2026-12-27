import { afterEach, describe, expect, it, vi } from 'vitest';
import type { MinionBlueprint } from '../../src/card/card-blueprint';
import { CARD_LOCATIONS } from '../../src/card/card.enums';
import type { MinionCard } from '../../src/card/entities/minion.entity';
import { GAME_PHASES, INTERACTION_STATES } from '../../src/game/game.enums';
import {
  EnhanceModifier,
  isEnhanced
} from '../../src/modifier/modifiers/enhance.modifier';
import { LoyaltyModifier } from '../../src/modifier/modifiers/loyalty.modifier';
import { OnEnterModifier } from '../../src/modifier/modifiers/on-enter.modifier';
import { SimpleManacostModifier } from '../../src/modifier/modifiers/simple-manacost-modifier';
import { deckOf, makeTestMinion } from '../helpers/test-cards';
import { TEST_PLAYER_IDS, TestSession, type TestPlayerId } from '../helpers/test-session';

const p1 = TEST_PLAYER_IDS.player1;

const onEnter = vi.fn();
const filler = makeTestMinion({ id: 'test-filler', manaSupply: 2 });
const enhanced: MinionBlueprint = makeTestMinion({
  id: 'test-enhanced',
  manaSupply: 2,
  manaCost: 2,
  async onInit(game, card) {
    await card.modifiers.add(new EnhanceModifier(game, card, { amount: 5 }));
    await card.modifiers.add(
      new OnEnterModifier(game, card, { handler: async () => onEnter(isEnhanced(card)) })
    );
  }
});

const isMainPhase = (snapshot: any) =>
  snapshot.kind === 'state' && snapshot.state.phase.state === GAME_PHASES.MAIN;

describe('Enhance', () => {
  const sessions: TestSession[] = [];

  afterEach(() => {
    for (const session of sessions.splice(0)) session.shutdown();
    onEnter.mockClear();
  });

  const start = async (mana: number) => {
    const session = await TestSession.builder()
      .withBlueprints(filler, enhanced)
      .withPlayer1Deck(deckOf(filler.id, 20))
      .withPlayer2Deck(deckOf(filler.id, 20))
      .build();
    sessions.push(session);
    await session.waitForSnapshot(isMainPhase);
    const current = session.game.turnSystem.initiativePlayer;
    if (current.id !== p1) await session.pass(current.id as TestPlayerId);
    session.player1.manaManager.set(mana);
    const card = await session.addCardToHand<MinionCard>(p1, enhanced.id);
    return { session, card };
  };

  const waitForSpaceSelection = (session: TestSession) =>
    vi.waitFor(() => {
      expect(session.interaction.state).toBe(INTERACTION_STATES.SELECTING_SPACE_ON_BOARD);
      expect(session.game.inputSystem.isPaused).toBe(true);
    });

  const play = async (session: TestSession, card: MinionCard) => {
    const playing = session.declarePlay(p1, card.id);
    await waitForSpaceSelection(session);
    await session.dispatch({
      type: 'selectSpaceOnBoard',
      payload: { playerId: p1, id: session.getBoardSpace(p1, 'base', 0).id }
    });
    await playing;
    expect(card.location).toBe(CARD_LOCATIONS.BASE);
  };

  it('costs X and is enhanced with X mana or more', async () => {
    const { session, card } = await start(6);
    expect([card.manaCost, isEnhanced(card)]).toEqual([5, true]);
    await play(session, card);
    expect(session.player1.mana).toBe(1);
    expect(onEnter).toHaveBeenLastCalledWith(true);
    // its own cost again on the board, whatever the mana
    session.player1.manaManager.set(9);
    expect(card.manaCost).toBe(2);
  });

  it('is played normally with less mana', async () => {
    const { session, card } = await start(4);
    expect([card.manaCost, isEnhanced(card)]).toEqual([2, false]);
    await play(session, card);
    expect(session.player1.mana).toBe(2);
    expect(onEnter).toHaveBeenLastCalledWith(false);
  });

  it('tells the client whether it is active', async () => {
    const { session, card } = await start(4);
    const modifier = card.modifiers.get(EnhanceModifier)!;
    expect(modifier.serialize().isActive).toBe(false);
    session.player1.manaManager.set(5);
    expect(modifier.serialize().isActive).toBe(true);
  });

  it('is settled again after the play is cancelled', async () => {
    const { session, card } = await start(5);
    const playing = session.declarePlay(p1, card.id);
    await waitForSpaceSelection(session);
    await session.dispatch({ type: 'cancelInteraction', payload: { playerId: p1 } });
    await playing;
    expect(card.location).toBe(CARD_LOCATIONS.HAND);
    session.player1.manaManager.set(4);
    expect([card.manaCost, isEnhanced(card)]).toEqual([2, false]);
  });

  it('is not made cheaper by cost reductions, but a higher cost is paid in full', async () => {
    const { session, card } = await start(5);
    const changeCost = (amount: number) =>
      card.modifiers.add(
        new SimpleManacostModifier(`test-cost-${amount}`, session.game, card, { amount })
      );
    await changeCost(-1);
    expect(card.manaCost).toBe(5);
    session.player1.manaManager.set(4);
    expect(card.manaCost).toBe(1);

    await changeCost(5);
    session.player1.manaManager.set(5);
    expect([card.manaCost, isEnhanced(card)]).toEqual([6, false]);
    session.player1.manaManager.set(6);
    expect([card.manaCost, isEnhanced(card)]).toEqual([6, true]);
  });

  it('adds Loyalty to X, and never makes the card unaffordable', async () => {
    const { session, card } = await start(5);
    await card.modifiers.add(new LoyaltyModifier(session.game, card, { amount: 1 }));
    vi.spyOn(card, 'isOffFaction', 'get').mockReturnValue(true);
    expect([card.manaCost, isEnhanced(card)]).toEqual([3, false]);
    session.player1.manaManager.set(6);
    expect([card.manaCost, isEnhanced(card)]).toEqual([6, true]);
  });
});
