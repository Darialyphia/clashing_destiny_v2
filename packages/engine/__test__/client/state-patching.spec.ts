import { afterEach, describe, expect, it, vi } from 'vitest';
import { CARD_LOCATIONS } from '../../src/card/card.enums';
import type { BoardSpaceViewModel } from '../../src/client/view-models/board-space.model';
import { GAME_PHASES, INTERACTION_STATES } from '../../src/game/game.enums';
import { OnEnterModifier } from '../../src/modifier/modifiers/on-enter.modifier';
import { connectClient } from '../helpers/test-client';
import { deckOf, makeTestMinion } from '../helpers/test-cards';
import { TEST_PLAYER_IDS, TestSession } from '../helpers/test-session';

const p1 = TEST_PLAYER_IDS.player1;
const p2 = TEST_PLAYER_IDS.player2;

const filler = makeTestMinion({ id: 'test-filler', manaSupply: 2 });

// enters and leaves the board within the same snapshot
const selfReserving = makeTestMinion({
  id: 'test-self-reserving',
  manaSupply: 2,
  async onInit(game, card) {
    await card.modifiers.add(
      new OnEnterModifier(game, card, {
        async handler() {
          await card.addToReserve();
        }
      })
    );
  }
});

const isMainPhase = (snapshot: any) =>
  snapshot.kind === 'state' && snapshot.state.phase.state === GAME_PHASES.MAIN;

describe('client state patching', () => {
  const sessions: TestSession[] = [];

  afterEach(() => {
    for (const session of sessions.splice(0)) session.shutdown();
  });

  it.each([
    { viewer: 'the player', viewerId: p1 },
    { viewer: 'the opponent', viewerId: p2 }
  ])(
    'frees the board space of a minion that left in the snapshot it was summoned in, for $viewer',
    async ({ viewerId }) => {
      const session = await TestSession.builder()
        .withBlueprints(filler, selfReserving)
        .withConfig({ SHOULD_PAY_MANA: false })
        .withPlayer1Deck(deckOf(filler.id, 10))
        .withPlayer2Deck(deckOf(filler.id, 10))
        .build();
      sessions.push(session);
      await session.waitForSnapshot(isMainPhase);

      const card = await session.addCardToHand(p1, selfReserving.id);
      await session.game.snapshotSystem.takeSnapshot();
      const { client, resync, waitToCatchUp } = await connectClient(session, viewerId);
      const space = session.getBoardSpace(p1, 'base', 0);

      const playing = session.declarePlay(p1, card.id);
      await vi.waitFor(() =>
        expect(session.game.interaction.getState()).not.toBe(INTERACTION_STATES.IDLE)
      );
      await session.dispatch({
        type: 'selectSpaceOnBoard',
        payload: { playerId: p1, id: space.id }
      });
      await playing;
      await waitToCatchUp();

      expect(card.location).toBe(CARD_LOCATIONS.RESERVE);
      expect(resync).not.toHaveBeenCalled();
      expect((client.state.entities[space.id] as BoardSpaceViewModel).card).toBeNull();
    }
  );
});
