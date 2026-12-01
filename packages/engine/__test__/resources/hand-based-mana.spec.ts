import { afterEach, describe, expect, it } from 'vitest';
import type { MinionBlueprint } from '../../src/card/card-blueprint';
import { defaultCardArt } from '../../src/card/card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../src/card/card.enums';
import { FACTION_IDS } from '../../src/card/factions/factions';
import { GAME_PHASES } from '../../src/game/game.enums';
import { SimpleSupplyModifier } from '../../src/modifier/modifiers/simple-supply-modifier';
import { TEST_PLAYER_IDS, TestSession, type DeckCard } from '../helpers/test-session';

const makeMinion = (id: string, manaSupply: number, manaCost = 1): MinionBlueprint => ({
  id,
  name: id,
  description: '',
  collectable: false,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/test'),
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.COMMON,
  manaCost,
  manaSupply,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.NEUTRAL,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 1,
  maxHp: 1,
  commandment: 0,
  canPlay: () => true,
  abilities: [],
  async onInit() {},
  async onPlay() {},
  aiHints: {
    shouldPlay: () => 1,
    shouldAttack: () => 1,
    shouldMove: () => 1,
    getThreatScore: () => 1
  }
});

const supply3 = makeMinion('test-supply-3', 3, 2);

const deckOf = (blueprintId: string, count: number): DeckCard[] =>
  Array.from({ length: count }, () => ({ blueprintId, isFoil: false }));

const isMainPhase = (snapshot: any) =>
  snapshot.kind === 'state' && snapshot.state.phase.state === GAME_PHASES.MAIN;

describe('Hand-based mana', () => {
  const sessions: TestSession[] = [];

  afterEach(() => {
    for (const session of sessions.splice(0)) session.shutdown();
  });

  const standardGame = () =>
    TestSession.builder()
      .withBlueprints(supply3)
      .withPlayer1Deck(deckOf(supply3.id, 10))
      .withPlayer2Deck(deckOf(supply3.id, 10));

  const start = async (builder = standardGame()) => {
    const session = await builder.build();
    sessions.push(session);
    await session.waitForSnapshot(isMainPhase);
    return session;
  };

  it('draws up to 5 cards and sets mana to the total Supply of the hand when the main phase begins', async () => {
    const session = await start();

    expect(session.getCardsInHand(TEST_PLAYER_IDS.player1)).toHaveLength(5);
    expect(session.player1.mana).toBe(15);
  });

  it('keeps mana unchanged when the hand changes during the turn, except for costs paid', async () => {
    const session = await start();
    const p1 = TEST_PLAYER_IDS.player1;

    await session.addCardToHand(p1, supply3.id);
    expect(session.player1.mana).toBe(15);

    const [cardToPlay] = session.getCardsInHand(p1);
    // the game pauses for the summon position, so the play resolves only after it is selected
    const playing = session.declarePlay(p1, cardToPlay.id);
    await session.waitForSnapshot(
      snapshot =>
        snapshot.kind === 'state' && snapshot.state.phase.state === GAME_PHASES.PLAY_CARD
    );
    // summon selection completes on the first space, no commit needed
    await session.dispatch({
      type: 'selectSpaceOnBoard',
      payload: { playerId: p1, id: session.getBoardSpace(p1, 'base', 0).id }
    });
    await playing;

    expect(session.getCardsInPlay(p1)).toContain(cardToPlay);
    expect(session.player1.mana).toBe(13);
  });

  const playToNextTurn = async (session: TestSession) => {
    await session.pass(TEST_PLAYER_IDS.player1);
    await session.pass(TEST_PLAYER_IDS.player2);
    await session.waitForSnapshot(
      snapshot => isMainPhase(snapshot) && session.game.turnSystem.elapsedTurns === 1
    );
  };

  it('refills the hand to 5 at the next turn and replaces unspent mana', async () => {
    const session = await start();
    const p1 = TEST_PLAYER_IDS.player1;
    await session.player1.spendMana(4);
    await session.getCardsInHand(p1)[0].removeFromCurrentLocation();

    await playToNextTurn(session);

    expect(session.getCardsInHand(p1)).toHaveLength(5);
    expect(session.player1.mana).toBe(15);
  });

  it('draws nothing when the hand already has more than 5 cards, and counts every card for mana', async () => {
    const session = await start();
    const p1 = TEST_PLAYER_IDS.player1;
    await session.addCardToHand(p1, supply3.id);

    await playToNextTurn(session);

    expect(session.getCardsInHand(p1)).toHaveLength(6);
    expect(session.player1.mana).toBe(18);
  });

  it('never counts a card for less than 0 Supply', async () => {
    const session = await start();
    const p1 = TEST_PLAYER_IDS.player1;
    const [taxedCard] = session.getCardsInHand(p1);
    await taxedCard.modifiers.add(
      new SimpleSupplyModifier('test-supply-tax', session.game, taxedCard, { amount: -5 })
    );

    expect(taxedCard.manaSupply).toBe(0);

    await playToNextTurn(session);

    expect(session.player1.mana).toBe(12);
  });

  it('lets effects give mana beyond the amount set at the start of the turn', async () => {
    const session = await start();

    await session.player1.gainMana(2);

    expect(session.player1.mana).toBe(17);
  });
});
