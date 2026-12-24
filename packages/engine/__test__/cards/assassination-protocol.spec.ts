import { afterEach, describe, expect, it, vi } from 'vitest';
import { CARD_LOCATIONS } from '../../src/card/card.enums';
import type { MinionCard } from '../../src/card/entities/minion.entity';
import type { SpellCard } from '../../src/card/entities/spell.entity';
import { GAME_PHASES, INTERACTION_STATES } from '../../src/game/game.enums';
import { BackstabModifier } from '../../src/modifier/modifiers/backstab.modifier';
import { deckOf, makeTestMinion } from '../helpers/test-cards';
import { TEST_PLAYER_IDS, TestSession } from '../helpers/test-session';

const p1 = TEST_PLAYER_IDS.player1;
const p2 = TEST_PLAYER_IDS.player2;
const LEFT = CARD_LOCATIONS.LEFT_BATTLEFIELD;

const filler = makeTestMinion({ id: 'test-filler', manaSupply: 2, manaCost: 9 });
const cheap = makeTestMinion({ id: 'test-cheap', manaSupply: 1, manaCost: 1 });
const medium = makeTestMinion({ id: 'test-medium', manaSupply: 1, manaCost: 2 });
const expensive = makeTestMinion({ id: 'test-expensive', manaSupply: 1, manaCost: 3 });

const isMainPhase = (snapshot: any) =>
  snapshot.kind === 'state' && snapshot.state.phase.state === GAME_PHASES.MAIN;

describe('Assassination Protocol', () => {
  const sessions: TestSession[] = [];

  afterEach(() => {
    for (const session of sessions.splice(0)) session.shutdown();
  });

  const start = async () => {
    const session = await TestSession.builder()
      .withBlueprints(filler, cheap, medium, expensive)
      .withConfig({ SHOULD_PAY_MANA: false })
      .withPlayer1Deck(deckOf(filler.id, 10))
      .withPlayer2Deck(deckOf(filler.id, 10))
      .build();
    sessions.push(session);
    await session.waitForSnapshot(isMainPhase);
    // the opening hand is all filler; keep it out of the cost comparisons
    for (const card of session.getCardsInHand(p1)) await card.discard();
    return session;
  };

  const waitForInteraction = (session: TestSession) =>
    vi.waitFor(() =>
      expect(session.game.interaction.getState()).not.toBe(INTERACTION_STATES.IDLE)
    );

  it('is not playable without an ally minion at a battlefield', async () => {
    const session = await start();
    await session.addMinionToBoard(p1, medium.id, 'base', 0);
    await session.addCardToHand(p1, cheap.id);
    const spell = await session.addCardToHand<SpellCard>(p1, 'assassinationProtocol');

    expect(spell.canPlay()).toBe(false);
  });

  it('is not playable when no minion in hand costs less than the battlefield minion', async () => {
    const session = await start();
    await session.addMinionToBoard(p1, medium.id, LEFT, 0);
    await session.addCardToHand(p1, medium.id);
    await session.addCardToHand(p1, expensive.id);
    const spell = await session.addCardToHand<SpellCard>(p1, 'assassinationProtocol');

    expect(spell.canPlay()).toBe(false);
  });

  it('is playable when a minion in hand costs less than the battlefield minion', async () => {
    const session = await start();
    await session.addMinionToBoard(p1, medium.id, LEFT, 0);
    await session.addCardToHand(p1, cheap.id);
    const spell = await session.addCardToHand<SpellCard>(p1, 'assassinationProtocol');

    expect(spell.canPlay()).toBe(true);
  });

  it('recalls the minion and plays a cheaper one in its space, ready, with Stealth and Backstab 1', async () => {
    const session = await start();
    const recalled = await session.addMinionToBoard(p1, medium.id, LEFT, 1);
    const replacement = await session.addCardToHand<MinionCard>(p1, cheap.id);
    await session.addCardToHand(p1, expensive.id);
    const spell = await session.addCardToHand<SpellCard>(p1, 'assassinationProtocol');
    const space = session.getBoardSpace(p1, LEFT, 1);

    const playing = session.declarePlay(p1, spell.id);
    await waitForInteraction(session);
    // a single target commits as soon as it is selected
    await session.dispatch({
      type: 'selectCardOnBoard',
      payload: { playerId: p1, cardId: recalled.id }
    });

    await vi.waitFor(() =>
      expect(session.game.interaction.getState()).toBe(INTERACTION_STATES.CHOOSING_CARDS)
    );
    const { ctx } = session.game.interaction.getContext<'choosing_cards'>();
    // the recalled minion and the costlier one are not offered
    expect(ctx.getChoices(session.player1).map(choice => choice.card)).toEqual([
      replacement
    ]);
    await session.chooseCards(p1, [0]);
    await playing;
    expect(recalled.location).toBe(CARD_LOCATIONS.HAND);
    expect(space.card).toBe(replacement);
    expect(replacement.isExhausted).toBe(false);
    expect(replacement.modifiers.has(BackstabModifier)).toBe(true);
  });
});
