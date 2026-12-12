import { describe, expect, it } from 'vitest';
import { CARD_KINDS } from '../../src/card/card.enums';
import {
  DEFAULT_FOIL_EFFECT,
  FOIL_EFFECTS,
  getDeckCardFoilEffectId,
  getFoilEffect
} from '../../src/card/foil-effects';
import { jaxi } from '../../src/card/sets/core/minions/jaxi';
import { miniJax } from '../../src/card/sets/core/minions/mini-jax';
import type { MinionCard } from '../../src/card/entities/minion.entity';
import { CardViewModel } from '../../src/client/view-models/card.model';
import { makeTestArtifact, makeTestMinion, makeTestSecret } from '../helpers/test-cards';
import {
  TEST_PLAYER_IDS,
  TestSessionBuilder,
  testLocation
} from '../helpers/test-session';

const { player1 } = TEST_PLAYER_IDS;
const minion = makeTestMinion({ id: 'foil-test-minion', manaSupply: 1 });
const artifact = makeTestArtifact('foil-test-artifact');
const secret = makeTestSecret('foil-test-secret');

const buildSession = (card: { isFoil: boolean; foilEffectId?: string | null }) =>
  new TestSessionBuilder()
    .withBlueprints(minion, artifact, secret)
    .withPlayer1Deck(
      [minion, artifact, secret, testLocation].map(({ id }) => ({
        blueprintId: id,
        ...card
      }))
    )
    .build();

const getCards = (session: Awaited<ReturnType<typeof buildSession>>) =>
  session.game.cardSystem.cards.filter(card => card.player.id === player1);

const getShownFoil = (card: { serialize: () => any }) =>
  new CardViewModel(card.serialize(), {}, null as any).art.foil;

describe('foil effects', () => {
  it('gives every kind of card the foil effect it has in the deck', async () => {
    const session = await buildSession({ isFoil: true, foilEffectId: 'storm' });

    const cards = getCards(session);

    expect(cards.map(card => card.kind).sort()).toEqual(
      [
        CARD_KINDS.MINION,
        CARD_KINDS.ARTIFACT,
        CARD_KINDS.SECRET,
        CARD_KINDS.LOCATION
      ].sort()
    );
    for (const card of cards) {
      expect(card.isFoil).toBe(true);
      expect(getShownFoil(card)).toEqual(FOIL_EFFECTS.storm.options);
    }
  });

  it.each([undefined, null, 'an-effect-that-was-removed'])(
    'shows the default foil effect for a card whose effect is %s',
    async foilEffectId => {
      const session = await buildSession({ isFoil: true, foilEffectId });

      for (const card of getCards(session)) {
        expect(getShownFoil(card)).toEqual(DEFAULT_FOIL_EFFECT.options);
      }
    }
  );

  it('gives the tokens a card makes its own foil effect', async () => {
    const session = await buildSession({ isFoil: false });
    const card = await session.game.playerSystem
      .getPlayerById(player1)!
      .generateCard<MinionCard>(jaxi.id, true, 'blaze');
    await card.playImmediatelyAt(session.getBoardSpace(player1, 'base', 0), {
      shouldExhaust: false
    });

    await card.destroy(card);

    const token = session.getCardsInPlay(player1).find(c => c.blueprintId === miniJax.id);
    expect(token?.isFoil).toBe(true);
    expect(token?.foilEffectId).toBe('blaze');
  });

  it('gives the copies of a card its own foil effect', async () => {
    const session = await buildSession({ isFoil: true, foilEffectId: 'diamond' });

    const copy = await getCards(session)[0].copy();

    expect(copy.foilEffectId).toBe('diamond');
  });
});

describe('getFoilEffect', () => {
  it('does not mistake the name of an object method for an effect', () => {
    expect(getFoilEffect('toString')).toBe(DEFAULT_FOIL_EFFECT);
  });
});

describe('getDeckCardFoilEffectId', () => {
  it('uses the foil effect of the deck, unless the card has its own', () => {
    const deck = { foilEffectId: 'storm' };

    expect(getDeckCardFoilEffectId(deck, {})).toBe('storm');
    expect(getDeckCardFoilEffectId(deck, { foilEffectId: 'crystal' })).toBe('crystal');
    expect(getDeckCardFoilEffectId({}, {})).toBeNull();
  });
});
