import { afterEach, describe, expect, it, vi } from 'vitest';
import { predict } from '../../src/card/card-actions-utils';
import type { CardBlueprint } from '../../src/card/card-blueprint';
import { CARD_LOCATIONS } from '../../src/card/card.enums';
import type { AnyCard } from '../../src/card/entities/card.entity';
import type { MinionCard } from '../../src/card/entities/minion.entity';
import type { SecretCard } from '../../src/card/entities/secret.entity';
import type { SpellCard } from '../../src/card/entities/spell.entity';
import { GAME_PHASES, INTERACTION_STATES } from '../../src/game/game.enums';
import { EmpoweredModifier } from '../../src/modifier/modifiers/empowered.modifier';
import { FleetingModifier } from '../../src/modifier/modifiers/fleeting.modifier';
import { OnEnterModifier } from '../../src/modifier/modifiers/on-enter.modifier';
import { RootedModifier } from '../../src/modifier/modifiers/rooted.modifier';
import { StunnedModifier } from '../../src/modifier/modifiers/stunned.modifier';
import { AbilityDamage } from '../../src/utils/damage';
import { deckOf, makeTestMinion, makeTestSecret } from '../helpers/test-cards';
import {
  TEST_PLAYER_IDS,
  TestSession,
  type DeckCard,
  type TestPlayerId
} from '../helpers/test-session';

const p1 = TEST_PLAYER_IDS.player1;
const p2 = TEST_PLAYER_IDS.player2;
const LEFT = CARD_LOCATIONS.LEFT_BATTLEFIELD;
const RIGHT = CARD_LOCATIONS.RIGHT_BATTLEFIELD;

const filler = makeTestMinion({ id: 'test-filler', manaSupply: 2, maxHp: 4 });
const onEnterMinion = makeTestMinion({
  id: 'test-on-enter',
  manaSupply: 2,
  async onInit(game, card) {
    await card.modifiers.add(new OnEnterModifier(game, card, { async handler() {} }));
  }
});
const fragile = makeTestMinion({ id: 'test-fragile', manaSupply: 2 });
const testSecret = makeTestSecret('test-secret');

const isMainPhase = (snapshot: any) =>
  snapshot.kind === 'state' && snapshot.state.phase.state === GAME_PHASES.MAIN;

describe('Neutral minions', () => {
  const sessions: TestSession[] = [];

  afterEach(() => {
    for (const session of sessions.splice(0)) session.shutdown();
  });

  const start = async ({
    player1Deck,
    blueprints = []
  }: { player1Deck?: DeckCard[]; blueprints?: CardBlueprint[] } = {}) => {
    const session = await TestSession.builder()
      .withBlueprints(filler, onEnterMinion, fragile, testSecret, ...blueprints)
      .withConfig({ SHOULD_PAY_MANA: false })
      .withPlayer1Deck(player1Deck ?? deckOf(filler.id, 10))
      .withPlayer2Deck(deckOf(filler.id, 10))
      .build();
    sessions.push(session);
    await session.waitForSnapshot(isMainPhase);
    return session;
  };

  const waitForInteraction = (session: TestSession) =>
    vi.waitFor(() =>
      expect(session.game.interaction.getState()).not.toBe(INTERACTION_STATES.IDLE)
    );

  const giveInitiativeTo = async (session: TestSession, playerId: TestPlayerId) => {
    const current = session.game.turnSystem.initiativePlayer;
    if (current.id !== playerId) await session.pass(current.id as TestPlayerId);
  };

  const playMinionAt = async (
    session: TestSession,
    playerId: TestPlayerId,
    blueprintId: string,
    zone: 'base' | typeof LEFT | typeof RIGHT,
    index: number,
    onEnter?: () => Promise<void>
  ) => {
    const card = await session.addCardToHand<MinionCard>(playerId, blueprintId);
    await giveInitiativeTo(session, playerId);
    const playing = session.declarePlay(playerId, card.id);
    await waitForInteraction(session);
    await session.dispatch({
      type: 'selectSpaceOnBoard',
      payload: { playerId, id: session.getBoardSpace(playerId, zone, index).id }
    });
    if (onEnter) {
      await waitForInteraction(session);
      await onEnter();
    }
    await playing;
    return card;
  };

  const playMinion = (
    session: TestSession,
    playerId: TestPlayerId,
    blueprintId: string,
    index: number,
    onEnter?: () => Promise<void>
  ) => playMinionAt(session, playerId, blueprintId, 'base', index, onEnter);

  const addMinion = (
    session: TestSession,
    playerId: TestPlayerId,
    blueprintId: string,
    zone: 'base' | typeof LEFT | typeof RIGHT,
    index: number
  ) =>
    session.addMinionToBoard(playerId, blueprintId, zone, index) as Promise<MinionCard>;

  const moveMinion = async (
    session: TestSession,
    minion: MinionCard,
    zone: typeof LEFT | typeof RIGHT,
    index: number
  ) => {
    const playerId = minion.player.id as TestPlayerId;
    await giveInitiativeTo(session, playerId);
    await session.move(playerId, minion.id, zone, index);
  };

  const score = async (session: TestSession, minion: MinionCard) => {
    const playerId = minion.player.id as TestPlayerId;
    await giveInitiativeTo(session, playerId);
    await session.dispatch({ type: 'score', payload: { playerId, minionId: minion.id } });
  };

  const attack = async (
    session: TestSession,
    attacker: MinionCard,
    target: MinionCard
  ) => {
    const playerId = attacker.player.id as TestPlayerId;
    await giveInitiativeTo(session, playerId);
    await session.dispatch({
      type: 'declareAttack',
      payload: { playerId, attackerId: attacker.id, targetId: target.id }
    });
  };

  const selectCard = (session: TestSession, playerId: TestPlayerId, card: AnyCard) =>
    session.dispatch({
      type: 'selectCardOnBoard',
      payload: { playerId, cardId: card.id }
    });

  const passToNextTurn = async (
    session: TestSession,
    onTurnEnd?: () => Promise<void>
  ) => {
    const turn = session.game.turnSystem.elapsedTurns;
    const first = session.game.turnSystem.initiativePlayer;
    await session.pass(first.id as TestPlayerId);
    const ending = session.pass(first.opponent.id as TestPlayerId);
    if (onTurnEnd) {
      await waitForInteraction(session);
      await onTurnEnd();
    }
    await ending;
    await session.waitForSnapshot(
      snapshot =>
        isMainPhase(snapshot) && session.game.turnSystem.elapsedTurns === turn + 1
    );
  };

  const locationAt = (session: TestSession, zone: typeof LEFT | typeof RIGHT) => {
    const key = zone === LEFT ? 'leftBattlefield' : 'rightBattlefield';
    return (session.player1.boardSide[key].locationCard ??
      session.player2.boardSide[key].locationCard)!;
  };

  const placeSecret = async (
    session: TestSession,
    playerId: TestPlayerId,
    zone: typeof LEFT | typeof RIGHT
  ) => {
    const player = session.getPlayer(playerId);
    const secret = await session.game.cardSystem.addCard<SecretCard>(
      player,
      testSecret.id,
      false
    );
    const battlefield =
      zone === LEFT
        ? player.boardSide.leftBattlefield
        : player.boardSide.rightBattlefield;
    await secret.playImmediatelyAt(battlefield, { cards: [], spaces: [], effect: null });
    return secret;
  };

  describe('Maw', () => {
    it('gains +0/+2/+2 when a card is discarded', async () => {
      const session = await start();
      const handSize = session.getCardsInHand(p1).length;

      const maw = await playMinion(session, p1, 'maw', 0, () =>
        session.chooseCards(p1, [0])
      );

      expect(maw.atk).toBe(3);
      expect(maw.maxHp).toBe(3);
      expect(maw.commandment).toBe(0);
      expect(session.getCardsInHand(p1)).toHaveLength(handSize - 1);
    });

    it('keeps its stats when nothing is discarded', async () => {
      const session = await start();
      const handSize = session.getCardsInHand(p1).length;

      const maw = await playMinion(session, p1, 'maw', 0, () =>
        session.chooseCards(p1, [])
      );

      expect(maw.atk).toBe(1);
      expect(maw.maxHp).toBe(1);
      expect(session.getCardsInHand(p1)).toHaveLength(handSize);
    });
  });

  describe('Sun Seer', () => {
    const commit = (session: TestSession, top: string[], bottom: string[]) =>
      session.dispatch({
        type: 'commitRearrangeCards',
        payload: {
          playerId: p1,
          buckets: [
            { id: 'top', cards: top },
            { id: 'bottom', cards: bottom }
          ]
        }
      });

    it('can put the next Location at the bottom of the Location deck', async () => {
      const session = await start();
      const locationDeck = session.player1.cardManager.locationDeck;
      const [next] = locationDeck.peek(1);

      await playMinion(session, p1, 'sun-seer', 0, () => commit(session, [], [next.id]));

      expect(locationDeck.cards.at(-1)).toBe(next);
      expect(locationDeck.peek(1)[0]).not.toBe(next);
    });

    it('can keep the next Location on top', async () => {
      const session = await start();
      const locationDeck = session.player1.cardManager.locationDeck;
      const order = [...locationDeck.cards];

      await playMinion(session, p1, 'sun-seer', 0, () =>
        commit(session, [order[0].id], [])
      );

      expect(locationDeck.cards).toEqual(order);
    });
  });

  describe('Araki Headhunter', () => {
    it('gains 2 mana when it kills a minion in combat', async () => {
      const session = await start();
      const araki = await addMinion(session, p1, 'araki-headhunter', LEFT, 0);
      const enemy = await addMinion(session, p2, fragile.id, LEFT, 0);
      const mana = session.player1.mana;

      await attack(session, araki, enemy);

      expect(enemy.isAlive).toBe(false);
      expect(session.player1.mana).toBe(mana + 2);
    });

    it('gains no mana when the minion survives', async () => {
      const session = await start();
      const araki = await addMinion(session, p1, 'araki-headhunter', LEFT, 0);
      const enemy = await addMinion(session, p2, filler.id, LEFT, 0);
      const mana = session.player1.mana;

      await attack(session, araki, enemy);

      expect(enemy.isAlive).toBe(true);
      expect(session.player1.mana).toBe(mana);
    });
  });

  describe('Cryptographer', () => {
    it('destroys the enemy Secret', async () => {
      const session = await start();
      const secret = await placeSecret(session, p2, LEFT);
      const handSize = session.getCardsInHand(p1).length;

      await playMinion(session, p1, 'cryptographer', 0);

      expect(secret.location).toBe(CARD_LOCATIONS.DISCARD_PILE);
      expect(session.player2.boardSide.leftBattlefield.secretCard).toBeNull();
      expect(session.getCardsInHand(p1)).toHaveLength(handSize);
    });

    it('destroys the enemy Secret on the chosen battlefield when there are two', async () => {
      const session = await start();
      const leftSecret = await placeSecret(session, p2, LEFT);
      const rightSecret = await placeSecret(session, p2, RIGHT);

      await playMinion(session, p1, 'cryptographer', 0, () =>
        selectCard(session, p1, locationAt(session, RIGHT))
      );

      expect(rightSecret.location).toBe(CARD_LOCATIONS.DISCARD_PILE);
      expect(leftSecret.location).toBe(LEFT);
    });

    it('draws a card when the opponent has no Secret', async () => {
      const session = await start();
      const ownSecret = await placeSecret(session, p1, LEFT);
      const handSize = session.getCardsInHand(p1).length;

      await playMinion(session, p1, 'cryptographer', 0);

      expect(session.getCardsInHand(p1)).toHaveLength(handSize + 1);
      expect(ownSecret.location).toBe(LEFT);
    });
  });

  describe('Ghost Lynx', () => {
    it('moves the enemy minion in front of it to its base when it engages', async () => {
      const session = await start();
      const lynx = await addMinion(session, p1, 'ghost-lynx', 'base', 0);
      const inFront = await addMinion(session, p2, filler.id, LEFT, 1);
      const besides = await addMinion(session, p2, filler.id, LEFT, 0);

      await moveMinion(session, lynx, LEFT, 1);

      expect(inFront.location).toBe(CARD_LOCATIONS.BASE);
      expect(besides.location).toBe(LEFT);
    });

    it('does not move a Rooted minion', async () => {
      const session = await start();
      const lynx = await addMinion(session, p1, 'ghost-lynx', 'base', 0);
      const inFront = await addMinion(session, p2, filler.id, LEFT, 1);
      await inFront.modifiers.add(new RootedModifier(session.game, inFront));

      await moveMinion(session, lynx, LEFT, 1);

      expect(inFront.location).toBe(LEFT);
    });
  });

  describe('Silhouette Tracer', () => {
    it('copies the Influence and Attack of the enemy minion in front of it', async () => {
      const session = await start();
      const tracer = await addMinion(session, p1, 'silhouette-tracer', 'base', 0);
      const argeon = await addMinion(session, p2, 'argeon-highmane', LEFT, 0);

      await moveMinion(session, tracer, LEFT, 0);

      expect(tracer.atk).toBe(argeon.atk);
      expect(tracer.commandment).toBe(argeon.commandment);
      expect(tracer.maxHp).toBe(3);
    });

    it('keeps its stats when no enemy is in front of it', async () => {
      const session = await start();
      const tracer = await addMinion(session, p1, 'silhouette-tracer', 'base', 0);
      await addMinion(session, p2, 'argeon-highmane', LEFT, 1);

      await moveMinion(session, tracer, LEFT, 0);

      expect(tracer.atk).toBe(1);
      expect(tracer.commandment).toBe(1);
    });
  });

  describe('Arrow Whistler', () => {
    it('deals 2 damage to an exhausted enemy minion at a battlefield when it enters', async () => {
      const session = await start();
      const enemy = await addMinion(session, p2, filler.id, LEFT, 0);
      await enemy.exhaust();

      await playMinion(session, p1, 'arrow-whistler', 0, () =>
        selectCard(session, p1, enemy)
      );

      expect(enemy.remainingHp).toBe(2);
    });

    it('ignores ready enemy minions', async () => {
      const session = await start();
      const enemy = await addMinion(session, p2, filler.id, LEFT, 0);

      await playMinion(session, p1, 'arrow-whistler', 0);

      expect(enemy.remainingHp).toBe(4);
    });
  });

  describe('Dustwailer', () => {
    it('exhausts the enemy minions on its battlefield when destroyed there', async () => {
      const session = await start();
      const dustwailer = await addMinion(session, p1, 'dustwailer', LEFT, 0);
      const enemyHere = await addMinion(session, p2, filler.id, LEFT, 1);
      const enemyElsewhere = await addMinion(session, p2, filler.id, RIGHT, 0);

      await dustwailer.destroy(dustwailer);

      expect(enemyHere.isExhausted).toBe(true);
      expect(enemyElsewhere.isExhausted).toBe(false);
    });

    it('exhausts nobody when destroyed in the base', async () => {
      const session = await start();
      const dustwailer = await addMinion(session, p1, 'dustwailer', 'base', 0);
      const enemy = await addMinion(session, p2, filler.id, LEFT, 0);

      await dustwailer.destroy(dustwailer);

      expect(enemy.isExhausted).toBe(false);
    });
  });

  describe('Moebius', () => {
    it('swaps its Attack and Health at the start of every turn', async () => {
      const session = await start();
      const moebius = await addMinion(session, p1, 'moebius', 'base', 0);

      await passToNextTurn(session);
      expect(moebius.atk).toBe(5);
      expect(moebius.maxHp).toBe(1);

      await passToNextTurn(session);
      expect(moebius.atk).toBe(1);
      expect(moebius.maxHp).toBe(5);
    });

    it('swaps its current Health, so damage does not carry over', async () => {
      const session = await start();
      const moebius = await addMinion(session, p1, 'moebius', 'base', 0);
      await moebius.takeDamage(moebius, new AbilityDamage(3));

      await passToNextTurn(session);

      expect(moebius.atk).toBe(2);
      expect(moebius.maxHp).toBe(1);
      expect(moebius.remainingHp).toBe(1);
    });
  });

  describe('Alcuin Loremaster', () => {
    // moved in for real: fixtures placed straight on a battlefield emit no event to enable its effect
    const deployAlcuin = async (session: TestSession) => {
      const alcuin = await addMinion(session, p1, 'alcuin-loremaster', 'base', 0);
      await moveMinion(session, alcuin, LEFT, 0);
      return alcuin;
    };

    it('reserves a card when an enemy scores at its battlefield', async () => {
      const session = await start();
      await deployAlcuin(session);
      const enemy = await addMinion(session, p2, filler.id, LEFT, 0);
      const reserveSize = session.getCardsInReserve(p1).length;

      await score(session, enemy);

      expect(session.getCardsInReserve(p1)).toHaveLength(reserveSize + 1);
    });

    it('ignores enemies scoring at the other battlefield, and allies scoring', async () => {
      const session = await start();
      await deployAlcuin(session);
      const enemyElsewhere = await addMinion(session, p2, filler.id, RIGHT, 0);
      const ally = await addMinion(session, p1, filler.id, LEFT, 1);
      const reserveSize = session.getCardsInReserve(p1).length;

      await score(session, enemyElsewhere);
      await score(session, ally);

      expect(session.getCardsInReserve(p1)).toHaveLength(reserveSize);
    });
  });

  describe('Rift Walker', () => {
    it('swaps the two Locations when it engages, and their effects follow', async () => {
      // Austerity: minions at its battlefield have -2/+0/+0
      const session = await start({
        player1Deck: [...deckOf(filler.id, 10), ...deckOf('austerity', 4)]
      });
      const left = locationAt(session, LEFT);
      const right = locationAt(session, RIGHT);
      const austerityZone = left.blueprintId === 'austerity' ? LEFT : RIGHT;
      const otherZone = austerityZone === LEFT ? RIGHT : LEFT;
      const enemy = await addMinion(session, p2, 'azurite-lion', otherZone, 0);
      const walker = await addMinion(session, p1, 'rift-walker', 'base', 0);
      expect(enemy.commandment).toBe(2);

      await moveMinion(session, walker, LEFT, 0);

      expect(locationAt(session, LEFT)).toBe(right);
      expect(locationAt(session, RIGHT)).toBe(left);
      expect(left.location).toBe(RIGHT);
      expect(right.location).toBe(LEFT);
      expect(enemy.commandment).toBe(0);
    });
  });

  describe('Archon Spellbinder', () => {
    it('makes enemy spells cost 1 more', async () => {
      const session = await start();
      await addMinion(session, p1, 'archon-spellbinder', 'base', 0);

      const enemySpell = await session.addCardToHand<SpellCard>(p2, 'phoenixFire');
      const ownSpell = await session.addCardToHand<SpellCard>(p1, 'phoenixFire');

      expect(enemySpell.manaCost).toBe(3);
      expect(ownSpell.manaCost).toBe(2);
    });

    it('protects itself and its allies on its battlefield from enemy spell targeting', async () => {
      const session = await start();
      const archon = await addMinion(session, p1, 'archon-spellbinder', LEFT, 0);
      const allyHere = await addMinion(session, p1, filler.id, LEFT, 1);
      const allyElsewhere = await addMinion(session, p1, filler.id, RIGHT, 0);

      const enemySpell = await session.addCardToHand<SpellCard>(p2, 'phoenixFire');
      const ownSpell = await session.addCardToHand<SpellCard>(p1, 'phoenixFire');

      expect(archon.canBeTargeted(enemySpell)).toBe(false);
      expect(allyHere.canBeTargeted(enemySpell)).toBe(false);
      expect(allyElsewhere.canBeTargeted(enemySpell)).toBe(true);
      expect(allyHere.canBeTargeted(ownSpell)).toBe(true);
    });
  });

  describe('Dreamgazer', () => {
    it('is summoned, ready, where the opponent scores and you have no minion', async () => {
      const session = await start();
      const dreamgazer = await session.addCardToHand<MinionCard>(p1, 'dreamgazer');
      const argeon = await addMinion(session, p2, 'argeon-highmane', LEFT, 0);

      await score(session, argeon);

      expect(dreamgazer.location).toBe(LEFT);
      expect(dreamgazer.isExhausted).toBe(false);
    });

    it('does not cost mana when it summons itself', async () => {
      const session = await TestSession.builder()
        .withBlueprints(filler)
        .withConfig({ SHOULD_PAY_MANA: true })
        .withPlayer1Deck(deckOf(filler.id, 10))
        .withPlayer2Deck(deckOf(filler.id, 10))
        .build();
      sessions.push(session);
      await session.waitForSnapshot(isMainPhase);

      const dreamgazer = await session.addCardToHand<MinionCard>(p1, 'dreamgazer');
      const argeon = await addMinion(session, p2, 'argeon-highmane', LEFT, 0);
      session.player1.manaManager.set(5);

      await score(session, argeon);

      expect(dreamgazer.location).toBe(LEFT);
      expect(session.player1.mana).toBe(5);
    });

    it('stays in hand when you have a minion there', async () => {
      const session = await start();
      const dreamgazer = await session.addCardToHand<MinionCard>(p1, 'dreamgazer');
      await addMinion(session, p1, filler.id, LEFT, 1);
      const argeon = await addMinion(session, p2, 'argeon-highmane', LEFT, 0);

      await score(session, argeon);

      expect(dreamgazer.location).toBe(CARD_LOCATIONS.HAND);
    });

    it('ignores your minions elsewhere, and only one is summoned at a time', async () => {
      const session = await start();
      const dreamgazers = [
        await session.addCardToHand<MinionCard>(p1, 'dreamgazer'),
        await session.addCardToHand<MinionCard>(p1, 'dreamgazer')
      ];
      await addMinion(session, p1, filler.id, 'base', 0);
      const argeon = await addMinion(session, p2, 'argeon-highmane', LEFT, 0);

      await score(session, argeon);

      expect(dreamgazers.map(card => card.location).sort()).toEqual(
        [CARD_LOCATIONS.HAND, LEFT].sort()
      );
    });

    it('stays in hand when you score', async () => {
      const session = await start();
      const dreamgazer = await session.addCardToHand<MinionCard>(p1, 'dreamgazer');
      const argeon = await addMinion(session, p1, 'argeon-highmane', LEFT, 0);

      await score(session, argeon);

      expect(dreamgazer.location).toBe(CARD_LOCATIONS.HAND);
    });
  });

  describe('Aethermaster', () => {
    // moved in for real: fixtures placed straight on a battlefield emit no event to enable its effect
    const deployAethermaster = async (session: TestSession) => {
      const aethermaster = await addMinion(session, p1, 'aethermaster', 'base', 0);
      await moveMinion(session, aethermaster, LEFT, 0);
      return aethermaster;
    };

    it('gives 2 extra mana at the start of next turn when it channels at a battlefield', async () => {
      const session = await start();
      await deployAethermaster(session);

      await passToNextTurn(session);
      expect(session.player1.mana).toBe(session.player1.maxMana + 2);
      expect(session.player2.mana).toBe(session.player2.maxMana);

      await passToNextTurn(session);
      expect(session.player1.mana).toBe(session.player1.maxMana + 2);
    });

    it('gives no mana in the base', async () => {
      const session = await start();
      await addMinion(session, p1, 'aethermaster', 'base', 0);

      await passToNextTurn(session);

      expect(session.player1.mana).toBe(session.player1.maxMana);
    });

    it('gives no mana when it is exhausted', async () => {
      const session = await start();
      const aethermaster = await deployAethermaster(session);
      await aethermaster.exhaust();

      await passToNextTurn(session);

      expect(session.player1.mana).toBe(session.player1.maxMana);
    });
  });

  describe('Dioltas', () => {
    const deployDioltas = async (session: TestSession) => {
      const dioltas = await addMinion(session, p1, 'dioltas', 'base', 0);
      await moveMinion(session, dioltas, LEFT, 0);
      return dioltas;
    };

    it('has Cleave', async () => {
      const session = await start();
      const dioltas = await addMinion(session, p1, 'dioltas', LEFT, 0);

      expect(dioltas.keywords.some(keyword => keyword.id === 'cleave')).toBe(true);
    });

    it('gains 1 influence when another enemy minion dies on its battlefield', async () => {
      const session = await start();
      const dioltas = await deployDioltas(session);
      const enemy = await addMinion(session, p2, filler.id, LEFT, 0);
      const battlefield = session.player1.boardSide.leftBattlefield;

      await enemy.destroy(dioltas);
      expect(battlefield.commandmentScore).toBe(1);

      expect(session.player2.boardSide.leftBattlefield.commandmentScore).toBe(0);
    });

    it('ignores deaths elsewhere and its own death', async () => {
      const session = await start();
      const dioltas = await deployDioltas(session);
      const enemyElsewhere = await addMinion(session, p2, filler.id, RIGHT, 0);

      await enemyElsewhere.destroy(dioltas);
      await dioltas.destroy(dioltas);

      expect(session.player1.boardSide.leftBattlefield.commandmentScore).toBe(0);
      expect(session.player1.boardSide.rightBattlefield.commandmentScore).toBe(0);
    });

    it('does nothing in the base', async () => {
      const session = await start();
      await addMinion(session, p1, 'dioltas', 'base', 0);
      const ally = await addMinion(session, p1, filler.id, 'base', 1);

      await ally.destroy(ally);

      expect(session.player1.boardSide.leftBattlefield.commandmentScore).toBe(0);
      expect(session.player1.boardSide.rightBattlefield.commandmentScore).toBe(0);
    });
  });

  describe('Frostbone Naga', () => {
    it('can be played at a battlefield, unlike minions without Airdrop', async () => {
      const session = await start();
      const naga = await session.addCardToHand<MinionCard>(p1, 'frostbone-naga');
      const other = await session.addCardToHand<MinionCard>(p1, filler.id);
      const leftSpace = session.getBoardSpace(p1, LEFT, 0);

      expect(naga.potentialSummonPositions).toContain(leftSpace);
      expect(other.potentialSummonPositions).not.toContain(leftSpace);
    });

    it('deals 2 damage to all other minions on the battlefield it is played at', async () => {
      const session = await start();
      const allyHere = await addMinion(session, p1, filler.id, LEFT, 1);
      const enemyHere = await addMinion(session, p2, filler.id, LEFT, 0);
      const enemyElsewhere = await addMinion(session, p2, filler.id, RIGHT, 0);
      const allyInBase = await addMinion(session, p1, filler.id, 'base', 0);

      const naga = await playMinionAt(session, p1, 'frostbone-naga', LEFT, 0);

      expect(naga.location).toBe(LEFT);
      expect(naga.remainingHp).toBe(naga.maxHp);
      expect(allyHere.remainingHp).toBe(2);
      expect(enemyHere.remainingHp).toBe(2);
      expect(enemyElsewhere.remainingHp).toBe(4);
      expect(allyInBase.remainingHp).toBe(4);
    });

    it('deals no damage when played in the base', async () => {
      const session = await start();
      const allyInBase = await addMinion(session, p1, filler.id, 'base', 1);

      await playMinionAt(session, p1, 'frostbone-naga', 'base', 0);

      expect(allyInBase.remainingHp).toBe(4);
    });
  });

  describe('Songweaver', () => {
    it('recalls the chosen ally minion and draws a card', async () => {
      const session = await start();
      const ally = await addMinion(session, p1, filler.id, LEFT, 0);
      const handSize = session.getCardsInHand(p1).length;

      await playMinion(session, p1, 'songweaver', 0, () => selectCard(session, p1, ally));

      expect(ally.location).toBe(CARD_LOCATIONS.HAND);
      // the recalled ally and the drawn card
      expect(session.getCardsInHand(p1)).toHaveLength(handSize + 2);
    });

    it('may be declined', async () => {
      const session = await start();
      const ally = await addMinion(session, p1, filler.id, LEFT, 0);
      const handSize = session.getCardsInHand(p1).length;

      await playMinion(session, p1, 'songweaver', 0, () => session.cancelInteraction(p1));

      expect(ally.location).toBe(LEFT);
      expect(session.getCardsInHand(p1)).toHaveLength(handSize);
    });

    it('only offers its other ally minions', async () => {
      const session = await start();
      const ally = await addMinion(session, p1, filler.id, LEFT, 0);
      const enemy = await addMinion(session, p2, filler.id, LEFT, 0);
      let eligibility: boolean[] = [];

      const songweaver = await playMinion(session, p1, 'songweaver', 0, async () => {
        const { ctx } = session.game.interaction.getContext<'selecting_cards_on_board'>();
        const self = session.getBoardSpace(p1, 'base', 0).card!;
        eligibility = [ally, enemy, self].map(card => ctx.isElligible(card, []));
        await session.cancelInteraction(p1);
      });

      expect(songweaver.location).toBe(CARD_LOCATIONS.BASE);
      expect(eligibility).toEqual([true, false, false]);
    });

    it('recalls nothing when it enters with a full hand, and no minion is lost', async () => {
      const session = await start();
      const ally = await addMinion(session, p1, filler.id, LEFT, 0);
      const songweaver = await session.addCardToHand<MinionCard>(p1, 'songweaver');
      await songweaver.removeFromCurrentLocation();
      while (!session.player1.cardManager.isHandFull) {
        await session.addCardToHand(p1, filler.id);
      }

      await songweaver.playImmediatelyAt(session.getBoardSpace(p1, 'base', 0), {});
      expect(songweaver.location).toBe(CARD_LOCATIONS.BASE);
      expect(ally.location).toBe(LEFT);

      await ally.addToHand();
      expect(ally.location).toBe(LEFT);
    });
  });

  describe('Skywing', () => {
    const selectSpace = (
      session: TestSession,
      zone: 'base' | typeof LEFT | typeof RIGHT,
      index: number
    ) =>
      session.dispatch({
        type: 'selectSpaceOnBoard',
        payload: { playerId: p1, id: session.getBoardSpace(p1, zone, index).id }
      });

    const waitForState = (
      session: TestSession,
      state: (typeof INTERACTION_STATES)[keyof typeof INTERACTION_STATES]
    ) =>
      vi.waitFor(() => {
        expect(session.game.interaction.getState()).toBe(state);
        // the state changes slightly before the game accepts an answer
        expect(session.game.inputSystem.isPaused).toBe(true);
      });

    const moveAlly = async (
      session: TestSession,
      ally: MinionCard,
      zone: 'base' | typeof LEFT | typeof RIGHT,
      index: number
    ) => {
      await waitForState(session, INTERACTION_STATES.SELECTING_CARDS_ON_BOARD);
      await selectCard(session, p1, ally);
      await waitForState(session, INTERACTION_STATES.SELECTING_SPACE_ON_BOARD);
      await selectSpace(session, zone, index);
      await vi.waitFor(() => expect(ally.location).toBe(zone));
    };

    it('moves up to 4 times, the same minion more than once if wanted', async () => {
      const session = await start();
      const first = await addMinion(session, p1, filler.id, 'base', 1);
      const second = await addMinion(session, p1, filler.id, LEFT, 0);

      await playMinion(session, p1, 'skywing', 0, async () => {
        await moveAlly(session, first, LEFT, 1);
        await moveAlly(session, second, RIGHT, 0);
        await moveAlly(session, first, 'base', 1);
        await moveAlly(session, first, RIGHT, 1);
      });

      expect(session.game.interaction.getState()).toBe(INTERACTION_STATES.IDLE);
      expect(first.location).toBe(RIGHT);
      expect(second.location).toBe(RIGHT);
    });

    it('must move an ally once, then may stop', async () => {
      const session = await start();
      const ally = await addMinion(session, p1, filler.id, LEFT, 0);

      await playMinion(session, p1, 'skywing', 0, async () => {
        await waitForState(session, INTERACTION_STATES.SELECTING_CARDS_ON_BOARD);
        const { ctx } = session.game.interaction.getContext<'selecting_cards_on_board'>();
        expect(ctx.canCancel).toBe(false);
        expect(ctx.canCommitSelection).toBe(false);

        await moveAlly(session, ally, RIGHT, 0);
        await waitForState(session, INTERACTION_STATES.SELECTING_CARDS_ON_BOARD);
        await session.cancelInteraction(p1);
      });

      expect(session.game.interaction.getState()).toBe(INTERACTION_STATES.IDLE);
      expect(ally.location).toBe(RIGHT);
    });

    it('only offers its other ally minions that can move', async () => {
      const session = await start();
      const ally = await addMinion(session, p1, filler.id, LEFT, 0);
      const rooted = await addMinion(session, p1, filler.id, LEFT, 1);
      const enemy = await addMinion(session, p2, filler.id, LEFT, 0);
      await rooted.modifiers.add(new RootedModifier(session.game, rooted));
      let eligibility: boolean[] = [];

      await playMinion(session, p1, 'skywing', 0, async () => {
        await waitForState(session, INTERACTION_STATES.SELECTING_CARDS_ON_BOARD);
        const { ctx } = session.game.interaction.getContext<'selecting_cards_on_board'>();
        const self = session.getBoardSpace(p1, 'base', 0).card!;
        eligibility = [ally, rooted, enemy, self].map(card => ctx.isElligible(card, []));
        await moveAlly(session, ally, 'base', 1);
        await waitForState(session, INTERACTION_STATES.SELECTING_CARDS_ON_BOARD);
        await session.cancelInteraction(p1);
      });

      expect(eligibility).toEqual([true, false, false, false]);
    });

    it('does nothing without another ally', async () => {
      const session = await start();
      const skywing = await playMinion(session, p1, 'skywing', 0);

      expect(session.game.interaction.getState()).toBe(INTERACTION_STATES.IDLE);
      expect(skywing.location).toBe(CARD_LOCATIONS.BASE);
    });
  });

  describe('Lodestar', () => {
    const waitForState = (
      session: TestSession,
      state: (typeof INTERACTION_STATES)[keyof typeof INTERACTION_STATES]
    ) =>
      vi.waitFor(() => {
        expect(session.game.interaction.getState()).toBe(state);
        // the state changes slightly before the game accepts an answer
        expect(session.game.inputSystem.isPaused).toBe(true);
      });

    const spaceId = (
      session: TestSession,
      zone: 'base' | typeof LEFT | typeof RIGHT,
      index: number
    ) => session.getBoardSpace(p1, zone, index).id;

    it('can be played at a battlefield, without triggering its On Move', async () => {
      const session = await start();
      const ally = await addMinion(session, p1, filler.id, 'base', 0);

      const lodestar = await playMinionAt(session, p1, 'lodestar', LEFT, 0);

      expect(lodestar.location).toBe(LEFT);
      expect(session.game.interaction.getState()).toBe(INTERACTION_STATES.IDLE);
      expect(ally.location).toBe(CARD_LOCATIONS.BASE);
    });

    it.each([
      ['the base', 'base'],
      ['the other battlefield', RIGHT]
    ] as const)('moves an ally from %s to the chosen space', async (_, from) => {
      const session = await start();
      const lodestar = await addMinion(session, p1, 'lodestar', 'base', 0);
      const ally = await addMinion(session, p1, filler.id, from, 1);

      const moving = moveMinion(session, lodestar, LEFT, 0);
      await waitForState(session, INTERACTION_STATES.SELECTING_CARDS_ON_BOARD);
      await selectCard(session, p1, ally);
      await waitForState(session, INTERACTION_STATES.SELECTING_SPACE_ON_BOARD);
      const { ctx } = session.game.interaction.getContext<'select_space_on_board'>();
      expect(ctx.isElligible(session.getBoardSpace(p1, RIGHT, 0), [])).toBe(false);
      expect(ctx.isElligible(session.getBoardSpace(p2, LEFT, 2), [])).toBe(false);
      await session.dispatch({
        type: 'selectSpaceOnBoard',
        payload: { playerId: p1, id: spaceId(session, LEFT, 2) }
      });
      await moving;

      await vi.waitFor(() => expect(ally.location).toBe(LEFT));
      expect(ally.position!.id).toBe(spaceId(session, LEFT, 2));
    });

    it('triggers when it is moved to the base by an effect', async () => {
      const session = await start();
      const lodestar = await addMinion(session, p1, 'lodestar', LEFT, 0);
      const ally = await addMinion(session, p1, filler.id, RIGHT, 0);

      const moving = lodestar.moveToSpace(session.getBoardSpace(p1, 'base', 0));
      await waitForInteraction(session);
      const { ctx } = session.game.interaction.getContext<'selecting_cards_on_board'>();
      expect(ctx.isElligible(ally, [])).toBe(true);
      await session.cancelInteraction(p1);
      await moving;
    });

    it('is optional', async () => {
      const session = await start();
      const lodestar = await addMinion(session, p1, 'lodestar', 'base', 0);
      const ally = await addMinion(session, p1, filler.id, 'base', 1);

      const moving = moveMinion(session, lodestar, LEFT, 0);
      await waitForState(session, INTERACTION_STATES.SELECTING_CARDS_ON_BOARD);
      await session.cancelInteraction(p1);
      await moving;

      expect(session.game.interaction.getState()).toBe(INTERACTION_STATES.IDLE);
      expect(ally.location).toBe(CARD_LOCATIONS.BASE);
    });

    it('only offers other allies at another location that can move', async () => {
      const session = await start();
      const lodestar = await addMinion(session, p1, 'lodestar', 'base', 0);
      const ally = await addMinion(session, p1, filler.id, 'base', 1);
      const rooted = await addMinion(session, p1, filler.id, 'base', 2);
      const here = await addMinion(session, p1, filler.id, LEFT, 1);
      const enemy = await addMinion(session, p2, filler.id, RIGHT, 0);
      await rooted.modifiers.add(new RootedModifier(session.game, rooted));

      const moving = moveMinion(session, lodestar, LEFT, 0);
      await waitForState(session, INTERACTION_STATES.SELECTING_CARDS_ON_BOARD);
      const { ctx } = session.game.interaction.getContext<'selecting_cards_on_board'>();
      const eligibility = [ally, rooted, here, enemy, lodestar].map(card =>
        ctx.isElligible(card, [])
      );
      await session.cancelInteraction(p1);
      await moving;

      expect(eligibility).toEqual([true, false, false, false, false]);
    });

    it('does nothing when its location is full', async () => {
      const session = await start();
      const lodestar = await addMinion(session, p1, 'lodestar', 'base', 0);
      await addMinion(session, p1, filler.id, 'base', 1);
      const { length } = session.player1.boardSide.leftBattlefield.spaces;
      for (let i = 1; i < length; i++) await addMinion(session, p1, filler.id, LEFT, i);

      await moveMinion(session, lodestar, LEFT, 0);

      expect(lodestar.location).toBe(LEFT);
      expect(session.game.interaction.getState()).toBe(INTERACTION_STATES.IDLE);
    });

    it('lets the AI evaluate its move with another Lodestar on the board', async () => {
      const session = await start();
      const lodestar = await addMinion(session, p1, 'lodestar', 'base', 0);
      await addMinion(session, p1, 'lodestar', 'base', 1);

      const value = lodestar.blueprint.aiHints.shouldMove(
        session.game,
        lodestar,
        session.getBoardSpace(p1, LEFT, 0)
      );

      expect(Number.isFinite(value)).toBe(true);
    });
  });

  describe('Windrunner', () => {
    it('can move twice per turn, between battlefields included, but not a third time', async () => {
      const session = await start();
      const windrunner = await addMinion(session, p1, 'windrunner', 'base', 0);

      await moveMinion(session, windrunner, LEFT, 0);
      expect(windrunner.canMoveManually).toBe(true);
      await moveMinion(session, windrunner, RIGHT, 0);

      expect(windrunner.location).toBe(RIGHT);
      expect(windrunner.canMoveManually).toBe(false);

      await passToNextTurn(session);
      expect(windrunner.canMoveManually).toBe(true);
    });

    it('leaves other minions with a single move', async () => {
      const session = await start();
      await addMinion(session, p1, 'windrunner', 'base', 0);
      const ally = await addMinion(session, p1, filler.id, 'base', 1);

      await moveMinion(session, ally, LEFT, 0);

      expect(ally.canMoveManually).toBe(false);
    });
  });

  describe('Bastion', () => {
    it('stuns the minions of both players as they enter, while at a battlefield', async () => {
      const session = await start();
      const bastion = await addMinion(session, p1, 'bastion', 'base', 0);
      await moveMinion(session, bastion, LEFT, 0);
      expect(bastion.modifiers.has(StunnedModifier)).toBe(false);

      const ally = await playMinion(session, p1, filler.id, 1);
      const enemy = await playMinion(session, p2, filler.id, 1);

      for (const minion of [ally, enemy]) {
        expect(minion.modifiers.has(StunnedModifier)).toBe(true);
        expect(minion.isExhausted).toBe(false);
      }

      await passToNextTurn(session);
      expect(enemy.modifiers.has(StunnedModifier)).toBe(false);
    });

    it('does nothing in the base, and does not stun itself', async () => {
      const session = await start();
      const bastion = await playMinion(session, p1, 'bastion', 0);
      const enemy = await playMinion(session, p2, filler.id, 1);

      expect(bastion.modifiers.has(StunnedModifier)).toBe(false);
      expect(enemy.modifiers.has(StunnedModifier)).toBe(false);
    });

    it('stops when it leaves the battlefield', async () => {
      const session = await start();
      const bastion = await addMinion(session, p1, 'bastion', 'base', 0);
      await moveMinion(session, bastion, LEFT, 0);
      await bastion.destroy(bastion);

      const enemy = await playMinion(session, p2, filler.id, 1);

      expect(enemy.modifiers.has(StunnedModifier)).toBe(false);
    });
  });

  describe('The Scientist', () => {
    it('predicts on enter, without dealing damage from the base', async () => {
      const session = await start();
      const enemy = await addMinion(session, p2, filler.id, 'base', 0);
      let chosen: AnyCard | undefined;

      await playMinion(session, p1, 'the-scientist', 0, async () => {
        const { ctx } = session.game.interaction.getContext<'choosing_cards'>();
        chosen = ctx.getChoices(session.player1)[1].card;
        await session.chooseCards(p1, [1]);
      });

      expect(session.player1.cardManager.mainDeck.peek(1)[0].id).toBe(chosen!.id);
      expect(session.game.interaction.getState()).toBe(INTERACTION_STATES.IDLE);
      expect(enemy.remainingHp).toBe(4);
    });

    it('deals 2 damage to the chosen minion when its player predicts, at a battlefield', async () => {
      const session = await start();
      const scientist = await addMinion(session, p1, 'the-scientist', LEFT, 0);
      const enemy = await addMinion(session, p2, filler.id, 'base', 0);

      const predicting = predict(session.game, scientist);
      await waitForInteraction(session);
      await session.chooseCards(p1, [0]);
      await waitForInteraction(session);
      await selectCard(session, p1, enemy);
      await predicting;

      expect(enemy.remainingHp).toBe(2);
    });

    it('ignores the opponent predicting', async () => {
      const session = await start();
      await addMinion(session, p1, 'the-scientist', LEFT, 0);
      const enemy = await addMinion(session, p2, filler.id, 'base', 0);

      const predicting = predict(session.game, enemy);
      await waitForInteraction(session);
      await session.chooseCards(p2, [0]);
      await predicting;

      expect(session.game.interaction.getState()).toBe(INTERACTION_STATES.IDLE);
      expect(enemy.remainingHp).toBe(4);
    });

    it('does nothing with an empty deck: there is nothing to predict', async () => {
      const session = await start();
      const { mainDeck } = session.player1.cardManager;
      for (const card of [...mainDeck.cards]) await card.sendToDiscardPile();
      const enemy = await addMinion(session, p2, filler.id, 'base', 0);

      const scientist = await playMinion(session, p1, 'the-scientist', 0);

      expect(scientist.location).toBe(CARD_LOCATIONS.BASE);
      expect(session.game.interaction.getState()).toBe(INTERACTION_STATES.IDLE);
      expect(enemy.remainingHp).toBe(4);
    });
  });

  describe('Celebrant', () => {
    it('adds 2 Ions to the deck, then predicts, which can find them', async () => {
      const session = await start();
      const { cardManager } = session.player1;
      for (const card of [...cardManager.mainDeck.cards]) await card.sendToDiscardPile();
      let ions: AnyCard[] = [];

      await playMinion(session, p1, 'celebrant', 0, async () => {
        ions = [...cardManager.mainDeck.cards];
        await session.chooseCards(p1, [0]);
        for (const index of [1, 2]) {
          await vi.waitFor(() =>
            expect(session.game.interaction.getState()).toBe(
              INTERACTION_STATES.SELECTING_SPACE_ON_BOARD
            )
          );
          await session.dispatch({
            type: 'selectSpaceOnBoard',
            payload: { playerId: p1, id: session.getBoardSpace(p1, 'base', index).id }
          });
        }
      });

      expect(ions.map(card => card.blueprintId)).toEqual(['ion', 'ion']);
      // both are seen, so both are played
      expect(ions.map(card => card.location)).toEqual([
        CARD_LOCATIONS.BASE,
        CARD_LOCATIONS.BASE
      ]);
      expect(cardManager.mainDeck.remaining).toBe(0);
    });
  });

  describe('Ion', () => {
    // a deck of 3 cards: predicting shows all of them
    const setup = async (
      ionCount: number,
      {
        isBaseFull = false,
        locationId
      }: { isBaseFull?: boolean; locationId?: string } = {}
    ) => {
      const session = await start({
        player1Deck: [
          ...deckOf(filler.id, 10),
          ...(locationId ? deckOf(locationId, 4) : [])
        ]
      });
      const { cardManager, manaManager } = session.player1;
      for (const card of [...cardManager.mainDeck.cards]) await card.sendToDiscardPile();
      const ions: MinionCard[] = [];
      for (let i = 0; i < 3; i++) {
        const isIon = i < ionCount;
        const card = await session.addCardToHand<MinionCard>(
          p1,
          isIon ? 'ion' : filler.id
        );
        await card.sendToBottomOfDeck();
        if (isIon) ions.push(card);
      }
      const ally = await addMinion(session, p1, filler.id, LEFT, 0);
      for (const index of isBaseFull ? session.player1.boardSide.base.keys() : []) {
        await addMinion(session, p1, filler.id, 'base', index);
      }
      const handSize = cardManager.hand.length;
      const spend = vi.spyOn(manaManager, 'spend');
      return { session, cardManager, ions, ally, handSize, spend };
    };

    /** picks the first card seen that matches, then chooses a space for each Ion */
    const predictWith = async (
      session: TestSession,
      source: AnyCard,
      pick: (card: AnyCard) => boolean,
      spaces: ['base' | typeof LEFT, number][] = []
    ) => {
      // through the queue, like any effect: the On Enter effects wait for the prediction to be over
      const predicting = session.game.inputSystem.schedule(() =>
        predict(session.game, source)
      );
      await waitForInteraction(session);
      const { ctx } = session.game.interaction.getContext<'choosing_cards'>();
      const index = ctx.getChoices(source.player).findIndex(({ card }) => pick(card));
      await session.chooseCards(source.player.id as TestPlayerId, [index]);
      for (const space of spaces) {
        await vi.waitFor(() =>
          expect(session.game.interaction.getState()).toBe(
            INTERACTION_STATES.SELECTING_SPACE_ON_BOARD
          )
        );
        await session.dispatch({
          type: 'selectSpaceOnBoard',
          payload: { playerId: p1, id: session.getBoardSpace(p1, ...space).id }
        });
      }
      await predicting;
      expect(session.game.interaction.getState()).toBe(INTERACTION_STATES.IDLE);
    };

    const isIon = (card: AnyCard) => card.blueprintId === 'ion';
    const isFiller = (card: AnyCard) => card.blueprintId === filler.id;

    it('draws a card when played from the hand', async () => {
      const { session, cardManager, handSize } = await setup(0);

      await playMinion(session, p1, 'ion', 0);

      await vi.waitFor(() => expect(cardManager.hand.length).toBe(handSize + 1));
      expect(cardManager.mainDeck.remaining).toBe(2);
    });

    it.each([
      ['another card', isFiller],
      ['it', isIon]
    ])('is played ready and for free, after choosing %s', async (_, pick) => {
      const { session, cardManager, ions, ally, handSize, spend } = await setup(1);

      await predictWith(session, ally, pick, [['base', 1]]);

      expect(ions[0].position).toBe(session.getBoardSpace(p1, 'base', 1));
      expect(ions[0].isExhausted).toBe(false);
      expect(spend).not.toHaveBeenCalled();
      await vi.waitFor(() => expect(cardManager.hand.length).toBe(handSize + 1));
      expect(cardManager.mainDeck.cards.map(card => card.blueprintId)).toEqual([
        filler.id
      ]);
    });

    it('is played once per copy seen', async () => {
      const { session, cardManager, ions, ally, handSize } = await setup(2);

      await predictWith(session, ally, isIon, [
        ['base', 0],
        ['base', 1]
      ]);

      expect(ions.map(card => card.location)).toEqual([
        CARD_LOCATIONS.BASE,
        CARD_LOCATIONS.BASE
      ]);
      // one card left to draw for the two of them
      await vi.waitFor(() => expect(cardManager.hand.length).toBe(handSize + 1));
    });

    it('stays in the deck with a full base', async () => {
      const { session, ions, ally } = await setup(1, { isBaseFull: true });
      expect(session.player1.boardSide.base.some(space => space.isEmpty)).toBe(false);

      await predictWith(session, ally, isFiller);

      expect(ions[0].location).toBe(CARD_LOCATIONS.MAIN_DECK);
    });

    it('can go straight to Tideworn Harbor, even with a full base', async () => {
      const { session, ions, ally } = await setup(1, {
        isBaseFull: true,
        locationId: 'tideworn-harbor'
      });
      expect(locationAt(session, LEFT).blueprintId).toBe('tideworn-harbor');

      await predictWith(session, ally, isFiller, [[LEFT, 1]]);

      expect(ions[0].position).toBe(session.getBoardSpace(p1, LEFT, 1));
    });

    it('stays in the deck when it was not among the cards seen', async () => {
      const { session, ions } = await setup(1);
      const enemy = await addMinion(session, p2, filler.id, LEFT, 0);

      await predictWith(session, enemy, isFiller);

      expect(ions[0].location).toBe(CARD_LOCATIONS.MAIN_DECK);
    });
  });

  describe('Astral Crusader', () => {
    const seen = ['test-seen-a', 'test-seen-b', 'test-seen-c'].map(id =>
      makeTestMinion({ id, manaSupply: 2 })
    );

    // a deck of 3 different cards: predicting shows all of them
    const setup = async (zone: 'base' | typeof LEFT = 'base') => {
      const session = await start({ blueprints: seen });
      const { cardManager } = session.player1;
      for (const card of [...cardManager.mainDeck.cards]) await card.sendToDiscardPile();
      for (const { id } of seen) {
        const card = await session.addCardToHand(p1, id);
        await card.sendToBottomOfDeck();
      }
      await addMinion(session, p1, 'astral-crusader', zone, 0);
      const copies = () =>
        cardManager.hand.filter(card => seen.some(({ id }) => id === card.blueprintId));
      return { session, cardManager, copies };
    };

    const predictWith = async (session: TestSession, card: AnyCard) => {
      const predicting = predict(session.game, card);
      await waitForInteraction(session);
      await session.chooseCards(card.player.id as TestPlayerId, [0]);
      await predicting;
    };

    it.each(['base', LEFT] as const)(
      'adds Fleeting copies of the cards not picked (%s)',
      async zone => {
        const { session, cardManager, copies } = await setup(zone);
        const ally = await addMinion(session, p1, filler.id, 'base', 1);

        await predictWith(session, ally);

        const deck = cardManager.mainDeck.cards.map(card => card.blueprintId);
        expect(deck).toHaveLength(3);
        const [picked] = cardManager.mainDeck.peek(1);
        expect(
          copies()
            .map(card => card.blueprintId)
            .sort()
        ).toEqual(deck.filter(id => id !== picked.blueprintId).sort());
        expect(copies().every(card => card.modifiers.has(FleetingModifier))).toBe(true);
      }
    );

    it('loses the copies at the end of the turn', async () => {
      const { session, copies } = await setup();
      await predictWith(session, session.player1.minions[0]);
      const added = copies();
      expect(added).toHaveLength(2);

      await passToNextTurn(session);

      expect(copies().some(card => added.includes(card))).toBe(false);
    });

    it('ignores the predictions of the opponent', async () => {
      const { session, cardManager } = await setup();
      const enemy = await addMinion(session, p2, filler.id, 'base', 0);
      const handSizes = () => [
        cardManager.hand.length,
        session.getCardsInHand(p2).length
      ];
      const before = handSizes();

      await predictWith(session, enemy);

      expect(handSizes()).toEqual(before);
    });

    it('only adds the copies the hand has room for', async () => {
      const { session, cardManager, copies } = await setup();
      while (cardManager.getRoomInHand() > 1) await session.addCardToHand(p1, filler.id);

      await predictWith(session, session.player1.minions[0]);

      expect(copies()).toHaveLength(1);
      expect(cardManager.isHandFull).toBe(true);
    });

    it('adds nothing for a Predict made at the end of the turn', async () => {
      const { session } = await setup();
      await addMinion(session, p1, 'fate-watcher', LEFT, 0);
      const generateCard = vi.spyOn(session.player1, 'generateCard');

      await passToNextTurn(session, async () => {
        await waitForInteraction(session);
        await session.chooseCards(p1, [0]);
      });

      expect(generateCard).not.toHaveBeenCalled();
    });

    it('has Double Attack', async () => {
      const session = await start();
      const crusader = await addMinion(session, p1, 'astral-crusader', LEFT, 0);
      const enemy = await addMinion(session, p2, 'astral-crusader', LEFT, 0);

      await attack(session, crusader, enemy);
      expect(enemy.remainingHp).toBe(3);
      expect(crusader.isExhausted).toBe(false);
    });
  });

  describe('Loreweaver', () => {
    const retreat = async (session: TestSession, minion: MinionCard) => {
      await giveInitiativeTo(session, p1);
      await session.move(p1, minion.id, 'base', 0);
    };

    it('is Empowered by retreating, without predicting for that move', async () => {
      const session = await start();
      const loreweaver = await addMinion(session, p1, 'loreweaver', LEFT, 0);

      await retreat(session, loreweaver);

      expect(session.game.interaction.getState()).toBe(INTERACTION_STATES.IDLE);
      expect(loreweaver.modifiers.has(EmpoweredModifier)).toBe(true);
      const { commandment, atk, maxHp } = loreweaver.blueprint;
      expect(loreweaver.commandment).toBe(commandment + 1);
      expect(loreweaver.atk).toBe(atk + 1);
      expect(loreweaver.maxHp).toBe(maxHp + 1);
    });

    it('does nothing when it moves to a battlefield before that', async () => {
      const session = await start();
      const loreweaver = await addMinion(session, p1, 'loreweaver', 'base', 0);

      await moveMinion(session, loreweaver, LEFT, 0);

      expect(session.game.interaction.getState()).toBe(INTERACTION_STATES.IDLE);
      expect(loreweaver.modifiers.has(EmpoweredModifier)).toBe(false);
      expect(loreweaver.atk).toBe(loreweaver.blueprint.atk);
    });

    it('predicts on every move while Empowered, and is Empowered only once', async () => {
      const session = await start();
      const loreweaver = await addMinion(session, p1, 'loreweaver', LEFT, 0);
      await retreat(session, loreweaver);

      for (const zone of [LEFT, 'base'] as const) {
        await passToNextTurn(session);
        await giveInitiativeTo(session, p1);
        const moving = session.move(p1, loreweaver.id, zone, 0);
        await waitForInteraction(session);
        expect(session.game.interaction.getState()).toBe(
          INTERACTION_STATES.CHOOSING_CARDS
        );
        await session.chooseCards(p1, [0]);
        await moving;
      }

      expect(loreweaver.location).toBe(CARD_LOCATIONS.BASE);
      expect(loreweaver.atk).toBe(loreweaver.blueprint.atk + 1);
    });

    it('is no longer Empowered once it leaves the board', async () => {
      const session = await start();
      const loreweaver = await addMinion(session, p1, 'loreweaver', LEFT, 0);
      await retreat(session, loreweaver);

      await loreweaver.addToHand();

      expect(loreweaver.modifiers.has(EmpoweredModifier)).toBe(false);
      expect(loreweaver.atk).toBe(loreweaver.blueprint.atk);
    });
  });

  describe('Owlbeast Sage', () => {
    const ABILITY = 'owlbeast-sage-ability';

    const isEmpowered = (sage: MinionCard) => sage.modifiers.has(EmpoweredModifier);

    const predictWith = async (session: TestSession, card: AnyCard) => {
      const predicting = predict(session.game, card);
      await waitForInteraction(session);
      await session.chooseCards(card.player.id as TestPlayerId, [0]);
      await predicting;
    };

    const canUseAbility = (sage: MinionCard) =>
      sage.abilityManager.getAbility(ABILITY)!.canUse;

    it('is Empowered as soon as its player predicts, each time it is not already', async () => {
      const session = await start();
      const ally = await addMinion(session, p1, filler.id, 'base', 0);
      const sage = await addMinion(session, p1, 'owlbeast-sage', 'base', 1);
      expect(isEmpowered(sage)).toBe(false);

      await predictWith(session, ally);
      expect(isEmpowered(sage)).toBe(true);

      await sage.modifiers.remove(EmpoweredModifier);
      await predictWith(session, ally);
      expect(isEmpowered(sage)).toBe(true);
    });

    it('ignores the opponent predicting, and the predictions made before it arrived', async () => {
      const session = await start();
      const ally = await addMinion(session, p1, filler.id, 'base', 0);
      const enemy = await addMinion(session, p2, filler.id, 'base', 0);
      await predictWith(session, ally);
      const sage = await addMinion(session, p1, 'owlbeast-sage', 'base', 1);
      await predictWith(session, enemy);

      await passToNextTurn(session);

      expect(isEmpowered(sage)).toBe(false);
    });

    it.each(['base', LEFT] as const)(
      'is Disempowered to buff its allies at its location this turn (%s)',
      async zone => {
        const session = await start();
        const sage = await addMinion(session, p1, 'owlbeast-sage', zone, 0);
        const ally = await addMinion(session, p1, filler.id, zone, 1);
        const elsewhere = await addMinion(session, p1, filler.id, RIGHT, 0);
        const enemy = await addMinion(session, p2, filler.id, zone, 0);
        await sage.modifiers.add(new EmpoweredModifier(session.game, sage));
        await giveInitiativeTo(session, p1);

        await session.useAbility(p1, sage.id, ABILITY);

        const bonuses = [ally, sage, elsewhere, enemy].map(minion => [
          minion.commandment - minion.blueprint.commandment,
          minion.atk - minion.blueprint.atk,
          minion.maxHp - minion.blueprint.maxHp
        ]);
        expect(bonuses).toEqual([
          [1, 0, 0],
          [0, 0, 0],
          [0, 0, 0],
          [0, 0, 0]
        ]);
        expect(isEmpowered(sage)).toBe(false);
        expect(sage.isExhausted).toBe(true);

        await passToNextTurn(session);
        expect(ally.commandment).toBe(ally.blueprint.commandment);
      }
    );

    it('cannot use its ability unless Empowered and with an ally at its location', async () => {
      const session = await start();
      const sage = await addMinion(session, p1, 'owlbeast-sage', LEFT, 0);
      await addMinion(session, p1, filler.id, 'base', 0);
      await giveInitiativeTo(session, p1);

      await sage.modifiers.add(new EmpoweredModifier(session.game, sage));
      expect(canUseAbility(sage)).toBe(false);

      await addMinion(session, p1, filler.id, LEFT, 1);
      expect(canUseAbility(sage)).toBe(true);

      await sage.modifiers.remove(EmpoweredModifier);
      expect(canUseAbility(sage)).toBe(false);
    });
  });

  describe('White Widow', () => {
    it('deals 2 damage to a minion at a battlefield when the opponent reserves a card', async () => {
      const session = await start();
      await addMinion(session, p1, 'white-widow', 'base', 0);
      const inBase = await addMinion(session, p2, filler.id, 'base', 0);
      const inBattle = await addMinion(session, p2, filler.id, LEFT, 0);
      let eligibility: boolean[] = [];

      // Chronomancer reserves a copy of the last card its player played this turn
      await playMinion(session, p2, filler.id, 2);
      await playMinion(session, p2, 'chronomancer', 1, async () => {
        const { ctx } = session.game.interaction.getContext<'selecting_cards_on_board'>();
        eligibility = [inBase, inBattle].map(card => ctx.isElligible(card, []));
        await selectCard(session, p1, inBattle);
      });

      expect(eligibility).toEqual([false, true]);
      expect(inBattle.remainingHp).toBe(2);
      expect(inBase.remainingHp).toBe(4);
    });

    it('triggers for each card reserved', async () => {
      const session = await start();
      await addMinion(session, p1, 'white-widow', 'base', 0);
      const enemy = await addMinion(session, p2, filler.id, LEFT, 0);

      const reserving = session.player2.cardManager.drawIntoReserve(2);
      for (const remainingHp of [2, 0]) {
        await waitForInteraction(session);
        await selectCard(session, p1, enemy);
        await vi.waitFor(() => expect(enemy.remainingHp).toBe(remainingHp));
      }
      await reserving;

      expect(session.getCardsInReserve(p2)).toHaveLength(2);
      expect(enemy.location).toBe(CARD_LOCATIONS.DISCARD_PILE);
    });

    it('ignores its owner reserving, and does nothing with no minion at a battlefield', async () => {
      const session = await start();
      await addMinion(session, p1, 'white-widow', 'base', 0);

      await session.player2.cardManager.drawIntoReserve(1);
      const enemy = await addMinion(session, p2, filler.id, LEFT, 0);
      await session.player1.cardManager.drawIntoReserve(1);

      expect(session.game.interaction.getState()).toBe(INTERACTION_STATES.IDLE);
      expect(enemy.remainingHp).toBe(4);
    });
  });
});
