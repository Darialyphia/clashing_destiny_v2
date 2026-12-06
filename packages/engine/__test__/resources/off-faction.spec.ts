import { afterEach, describe, expect, it } from 'vitest';
import { FACTION_IDS } from '../../src/card/factions/factions';
import { GAME_PHASES } from '../../src/game/game.enums';
import { TEST_PLAYER_IDS, TestSession } from '../helpers/test-session';
import { deckOf, makeTestMinion } from '../helpers/test-cards';
import { LoyaltyModifier } from '../../src/modifier/modifiers/loyalty.modifier';

const neutral = makeTestMinion({ id: 'test-neutral', manaSupply: 2 });
const lyonar = makeTestMinion({
  id: 'test-lyonar',
  manaSupply: 2,
  factionId: FACTION_IDS.LYONAR
});
const songhai = makeTestMinion({
  id: 'test-songhai',
  manaSupply: 2,
  factionId: FACTION_IDS.SONGHAI
});
const songhaiNoSupply = makeTestMinion({
  id: 'test-songhai-no-supply',
  manaSupply: 0,
  factionId: FACTION_IDS.SONGHAI
});

const songhaiLoyalty2 = makeTestMinion({
  id: 'test-songhai-loyalty-2',
  manaSupply: 2,
  manaCost: 3,
  factionId: FACTION_IDS.SONGHAI,
  async onInit(game, card) {
    await card.modifiers.add(new LoyaltyModifier(game, card, { amount: 2 }));
  }
});

const isMainPhase = (snapshot: any) =>
  snapshot.kind === 'state' && snapshot.state.phase.state === GAME_PHASES.MAIN;

describe('Off-faction cards', () => {
  const sessions: TestSession[] = [];

  afterEach(() => {
    for (const session of sessions.splice(0)) session.shutdown();
  });

  const lyonarVsSonghai = () =>
    TestSession.builder()
      .withBlueprints(neutral, lyonar, songhai, songhaiNoSupply, songhaiLoyalty2)
      .withPlayer1Deck(deckOf(neutral.id, 10))
      .withPlayer2Deck(deckOf(neutral.id, 10))
      .withDeckFaction(TEST_PLAYER_IDS.player1, FACTION_IDS.LYONAR)
      .withDeckFaction(TEST_PLAYER_IDS.player2, FACTION_IDS.SONGHAI);

  const start = async (builder = lyonarVsSonghai()) => {
    const session = await builder.build();
    sessions.push(session);
    await session.waitForSnapshot(isMainPhase);
    return session;
  };

  it('have 1 less Supply, never below 0, while Neutral and same-faction cards keep theirs', async () => {
    const session = await start();
    const p1 = TEST_PLAYER_IDS.player1;

    const offFaction = await session.addCardToHand(p1, songhai.id);
    const offFactionNoSupply = await session.addCardToHand(p1, songhaiNoSupply.id);
    const sameFaction = await session.addCardToHand(p1, lyonar.id);
    const neutralCard = await session.addCardToHand(p1, neutral.id);

    expect(offFaction.manaSupply).toBe(1);
    expect(offFactionNoSupply.manaSupply).toBe(0);
    expect(sameFaction.manaSupply).toBe(2);
    expect(neutralCard.manaSupply).toBe(2);
  });

  it('give 1 less mana each when the hand is counted at the start of the turn', async () => {
    const session = await start(
      lyonarVsSonghai().withPlayer1Deck([...deckOf(songhai.id, 2), ...deckOf(neutral.id, 8)])
    );

    expect(session.player1.mana).toBe(8);
  });

  it('are not penalized when the player has no Deck Faction', async () => {
    const session = await start(
      lyonarVsSonghai()
        .withPlayer1Deck(deckOf(songhai.id, 10))
        .withDeckFaction(TEST_PLAYER_IDS.player1, null)
    );

    expect(session.player1.mana).toBe(10);
  });

  it('are measured against the Deck Faction of the player who has the card', async () => {
    const session = await start();

    const lyonarCardForSonghaiPlayer = await session.addCardToHand(
      TEST_PLAYER_IDS.player2,
      lyonar.id
    );

    expect(lyonarCardForSonghaiPlayer.manaSupply).toBe(1);
  });

  it('with Loyalty X cost X more only while Off-faction', async () => {
    const session = await start();

    const offFaction = await session.addCardToHand(TEST_PLAYER_IDS.player1, songhaiLoyalty2.id);
    const sameFaction = await session.addCardToHand(
      TEST_PLAYER_IDS.player2,
      songhaiLoyalty2.id
    );

    expect(offFaction.manaCost).toBe(5);
    expect(sameFaction.manaCost).toBe(3);
  });
});
