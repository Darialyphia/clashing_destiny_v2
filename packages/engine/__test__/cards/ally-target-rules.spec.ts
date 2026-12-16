import { afterEach, describe, expect, it, vi } from 'vitest';
import { CARD_LOCATIONS } from '../../src/card/card.enums';
import type { SpellCard } from '../../src/card/entities/spell.entity';
import { GAME_PHASES, INTERACTION_STATES } from '../../src/game/game.enums';
import { deckOf, makeTestMinion } from '../helpers/test-cards';
import { TEST_PLAYER_IDS, TestSession } from '../helpers/test-session';

const p1 = TEST_PLAYER_IDS.player1;
const p2 = TEST_PLAYER_IDS.player2;
const LEFT = CARD_LOCATIONS.LEFT_BATTLEFIELD;

const filler = makeTestMinion({ id: 'test-filler', manaSupply: 2, manaCost: 9 });

const isMainPhase = (snapshot: any) =>
  snapshot.kind === 'state' && snapshot.state.phase.state === GAME_PHASES.MAIN;

describe('ally target rules', () => {
  const sessions: TestSession[] = [];

  afterEach(() => {
    for (const session of sessions.splice(0)) session.shutdown();
  });

  const start = async () => {
    const session = await TestSession.builder()
      .withBlueprints(filler)
      .withConfig({ SHOULD_PAY_MANA: false })
      .withPlayer1Deck(deckOf(filler.id, 10))
      .withPlayer2Deck(deckOf(filler.id, 10))
      .build();
    sessions.push(session);
    await session.waitForSnapshot(isMainPhase);
    return session;
  };

  it.each(['scionsFirstWish', 'mistWalking'])(
    '%s only offers ally minions as targets',
    async blueprintId => {
      const session = await start();
      const ally = await session.addMinionToBoard(p1, filler.id, LEFT, 0);
      const enemy = await session.addMinionToBoard(p2, filler.id, LEFT, 0);
      const spell = await session.addCardToHand<SpellCard>(p1, blueprintId);

      void session.declarePlay(p1, spell.id);
      await vi.waitFor(() =>
        expect(session.game.interaction.getState()).toBe(
          INTERACTION_STATES.SELECTING_CARDS_ON_BOARD
        )
      );
      const { ctx } = session.game.interaction.getContext<'selecting_cards_on_board'>();

      expect(ctx.isElligible(ally, [])).toBe(true);
      expect(ctx.isElligible(enemy, [])).toBe(false);
    }
  );
});
