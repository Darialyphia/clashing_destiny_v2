import { afterEach, describe, expect, it, vi } from 'vitest';
import { AIMoveEvaluator } from '../../src/ai/ai-move-evaluator';
import { evaluateDestroy } from '../../src/ai/evaluation';
import type { BoardSpace } from '../../src/board/board-space.entity';
import { CARD_LOCATIONS } from '../../src/card/card.enums';
import type { AnyCard } from '../../src/card/entities/card.entity';
import type { MinionCard } from '../../src/card/entities/minion.entity';
import type { SpellCard } from '../../src/card/entities/spell.entity';
import { GAME_PHASES, INTERACTION_STATES } from '../../src/game/game.enums';
import { VulnerableModifier } from '../../src/modifier/modifiers/vulnerable.modifier';
import { AbilityDamage } from '../../src/utils/damage';
import { deckOf, makeTestMinion } from '../helpers/test-cards';
import { TEST_PLAYER_IDS, TestSession, type TestPlayerId } from '../helpers/test-session';

const p1 = TEST_PLAYER_IDS.player1;
const p2 = TEST_PLAYER_IDS.player2;
const LEFT = CARD_LOCATIONS.LEFT_BATTLEFIELD;
const RIGHT = CARD_LOCATIONS.RIGHT_BATTLEFIELD;
type Zone = 'base' | typeof LEFT | typeof RIGHT;

const filler = makeTestMinion({ id: 'test-filler', manaSupply: 2, maxHp: 4 });

const isMainPhase = (snapshot: any) =>
  snapshot.kind === 'state' && snapshot.state.phase.state === GAME_PHASES.MAIN;

describe('Abyssian spells', () => {
  const sessions: TestSession[] = [];

  afterEach(() => {
    for (const session of sessions.splice(0)) session.shutdown();
  });

  const start = async ({ payMana = false }: { payMana?: boolean } = {}) => {
    const session = await TestSession.builder()
      .withBlueprints(filler)
      .withConfig({ SHOULD_PAY_MANA: payMana })
      .withPlayer1Deck(deckOf(filler.id, 20))
      .withPlayer2Deck(deckOf(filler.id, 20))
      .build();
    sessions.push(session);
    await session.waitForSnapshot(isMainPhase);
    return session;
  };

  const add = (
    session: TestSession,
    playerId: TestPlayerId,
    zone: Zone,
    index: number,
    blueprintId: string = filler.id
  ) => session.addMinionToBoard(playerId, blueprintId, zone, index);

  const giveInitiativeTo = async (session: TestSession, playerId: TestPlayerId) => {
    const current = session.game.turnSystem.initiativePlayer;
    if (current.id !== playerId) await session.pass(current.id as TestPlayerId);
  };

  const isCard = (target: AnyCard | BoardSpace): target is AnyCard =>
    'blueprint' in target;

  // a spell can ask for several selections in a row: waits for the game to pause on a new one
  const waitForSelection = async (
    session: TestSession,
    previous: unknown,
    isDone = () => false
  ) => {
    await vi.waitFor(() => {
      const { state, ctx } = session.interaction;
      const isNew =
        state !== INTERACTION_STATES.IDLE &&
        ctx !== previous &&
        session.game.inputSystem.isPaused;
      expect(isNew || isDone()).toBe(true);
    });
    return session.interaction.ctx;
  };

  /**
   * plays a spell from the hand of player 1, picking its targets in order
   */
  const cast = async (
    session: TestSession,
    blueprintId: string,
    ...targets: (AnyCard | BoardSpace)[]
  ) => {
    const spell = await session.addCardToHand<SpellCard>(p1, blueprintId);
    await giveInitiativeTo(session, p1);
    const playing = session.declarePlay(p1, spell.id);
    let selection: unknown;
    for (const target of targets) {
      selection = await waitForSelection(session, selection);
      expect(session.interaction.state).toBe(
        isCard(target)
          ? INTERACTION_STATES.SELECTING_CARDS_ON_BOARD
          : INTERACTION_STATES.SELECTING_SPACE_ON_BOARD
      );
      await session.dispatch(
        isCard(target)
          ? { type: 'selectCardOnBoard', payload: { playerId: p1, cardId: target.id } }
          : { type: 'selectSpaceOnBoard', payload: { playerId: p1, id: target.id } }
      );
    }
    await playing;
    expect(spell.location).toBe(CARD_LOCATIONS.DISCARD_PILE);
    return spell;
  };

  // the space picked by spells without a target, or standing for its battlefield
  const spaceAt = (
    session: TestSession,
    zone: Zone,
    index = 0,
    playerId: TestPlayerId = p1
  ) => session.getBoardSpace(playerId, zone, index);

  const nextTurn = async (session: TestSession) => {
    const turn = session.game.turnSystem.elapsedTurns;
    const first = session.game.turnSystem.initiativePlayer;
    await session.pass(first.id as TestPlayerId);
    await session.pass(first.opponent.id as TestPlayerId);
    await session.waitForSnapshot(
      snapshot =>
        isMainPhase(snapshot) && session.game.turnSystem.elapsedTurns === turn + 1
    );
  };

  const wraithlingsAt = (session: TestSession, zone: Zone) =>
    session.player1.minions.filter(
      minion => minion.blueprintId === 'wraithling' && minion.location === zone
    );

  const statsOf = (minion: MinionCard) => [minion.commandment, minion.atk, minion.maxHp];

  const damageTaken = (minion: MinionCard) => minion.maxHp - minion.remainingHp;

  const hurt = (minion: MinionCard, amount: number) =>
    minion.takeDamage(minion, new AbilityDamage(amount));

  // what the AI thinks of playing a spell right now
  const evaluatePlay = async (session: TestSession, blueprintId: string) => {
    const spell = await session.addCardToHand<SpellCard>(p1, blueprintId);
    const value = spell.blueprint.aiHints.shouldPlay(session.game, spell);
    await spell.sendToBanishPile();
    return value;
  };

  // the targets the AI picks for a spell, until it is played
  const castWithAI = async (session: TestSession, blueprintId: string) => {
    const spell = await session.addCardToHand<SpellCard>(p1, blueprintId);
    await giveInitiativeTo(session, p1);
    const ai = new AIMoveEvaluator(session.game, p1);
    const picked: string[] = [];
    const playing = session.declarePlay(p1, spell.id);
    let isDone = false;
    void playing.then(() => (isDone = true));

    let selection: unknown;
    while (!isDone) {
      selection = await waitForSelection(session, selection, () => isDone);
      if (isDone) break;
      const [{ input }] = ai.getPossibleMoves();
      const payload = input.payload as { cardId?: string; id?: string };
      picked.push(payload.cardId ?? payload.id ?? input.type);
      await session.dispatch(input);
    }
    return picked;
  };

  describe('Wraithling Swarm', () => {
    it('summons 3 ready Wraithlings in the base', async () => {
      const session = await start();
      await cast(session, 'wraithling-swarm', spaceAt(session, LEFT));

      const summoned = wraithlingsAt(session, 'base');
      expect(summoned).toHaveLength(3);
      expect(summoned.some(minion => minion.isExhausted)).toBe(false);
    });

    it('summons as many as there is room for', async () => {
      const session = await start();
      const spaces = session.player1.boardSide.base;
      for (let index = 0; index < spaces.length - 1; index++) {
        await add(session, p1, 'base', index);
      }

      await cast(session, 'wraithling-swarm', spaceAt(session, LEFT));
      expect(wraithlingsAt(session, 'base')).toHaveLength(1);

      const other = await session.addCardToHand<SpellCard>(p1, 'wraithling-swarm');
      expect(other.canPlay()).toBe(false);
    });
  });

  describe('Void Pulse', () => {
    it('steals 1 influence at the chosen battlefield, from either side of it', async () => {
      const session = await start();
      const { leftBattlefield } = session.player1.boardSide;
      leftBattlefield.setScore(1);
      leftBattlefield.opponentBattlefield.setScore(3);

      await cast(session, 'void-pulse', spaceAt(session, LEFT));
      await cast(session, 'void-pulse', spaceAt(session, LEFT, 0, p2));

      expect(leftBattlefield.commandmentScore).toBe(3);
      expect(leftBattlefield.opponentCommandmentScore).toBe(1);
      expect(session.player1.boardSide.rightBattlefield.commandmentScore).toBe(0);
    });
  });

  describe('Soulshatter Pact', () => {
    it('gives all ally minions +0/+2/+0 until the end of the turn', async () => {
      const session = await start();
      const allies = [await add(session, p1, 'base', 0), await add(session, p1, LEFT, 0)];
      const enemy = await add(session, p2, LEFT, 0);
      const [cmd, atk, hp] = statsOf(enemy);

      await cast(session, 'soulshatter-pact', spaceAt(session, LEFT));
      expect(allies.map(statsOf)).toEqual([
        [cmd, atk + 2, hp],
        [cmd, atk + 2, hp]
      ]);
      expect(statsOf(enemy)).toEqual([cmd, atk, hp]);

      await nextTurn(session);
      expect(allies.map(statsOf)).toEqual([
        [cmd, atk, hp],
        [cmd, atk, hp]
      ]);
    });

    it('is only worth it for the AI when it lets an ally destroy an enemy', async () => {
      const session = await start();
      const ally = await add(session, p1, LEFT, 0);
      expect(await evaluatePlay(session, 'soulshatter-pact')).toBe(0);

      const enemy = await add(session, p2, LEFT, 0);
      await hurt(enemy, enemy.maxHp - ally.atk - 1);
      expect(await evaluatePlay(session, 'soulshatter-pact')).toBeGreaterThan(0);

      await hurt(enemy, 1);
      expect(await evaluatePlay(session, 'soulshatter-pact')).toBe(0);
    });
  });

  describe('Ritual Banishing', () => {
    it('destroys the ally and banishes the enemy', async () => {
      const session = await start();
      const ally = await add(session, p1, 'base', 0);
      const enemy = await add(session, p2, LEFT, 0);

      await cast(session, 'ritual-banishing', enemy, ally);

      expect(ally.location).toBe(CARD_LOCATIONS.DISCARD_PILE);
      expect(enemy.location).toBe(CARD_LOCATIONS.BANISH_PILE);
    });

    it('needs both an ally to destroy and an enemy at a battlefield', async () => {
      const session = await start();
      const spell = await session.addCardToHand<SpellCard>(p1, 'ritual-banishing');
      await giveInitiativeTo(session, p1);
      await add(session, p2, 'base', 0);
      await add(session, p1, 'base', 0);
      expect(spell.canPlay()).toBe(false);

      await add(session, p2, LEFT, 0);
      expect(spell.canPlay()).toBe(true);
    });

    it('makes the AI give up its least valuable ally', async () => {
      const session = await start();
      await add(session, p1, 'base', 0, 'black-solus');
      const token = await add(session, p1, 'base', 1, 'wraithling');
      const enemy = await add(session, p2, LEFT, 0, 'black-solus');

      expect(await castWithAI(session, 'ritual-banishing')).toEqual([enemy.id, token.id]);
    });
  });

  describe('Rite of the Undervault', () => {
    it('fills the Reserve up to 3 cards', async () => {
      const session = await start();
      await session.addCardToReserve(p1, filler.id);

      await cast(session, 'rite-of-the-undervault', spaceAt(session, LEFT));
      expect(session.getCardsInReserve(p1)).toHaveLength(3);

      const other = await session.addCardToHand<SpellCard>(p1, 'rite-of-the-undervault');
      expect(other.canPlay()).toBe(false);
    });
  });

  describe('Dark Seed', () => {
    it('gives enemies at the chosen battlefield -1/-1/-1 until the end of the turn', async () => {
      const session = await start();
      const here = [await add(session, p2, LEFT, 0), await add(session, p2, LEFT, 1)];
      const others = [
        await add(session, p1, LEFT, 0),
        await add(session, p2, RIGHT, 0),
        await add(session, p2, 'base', 0)
      ];
      const [cmd, atk, hp] = statsOf(here[0]);
      const debuffed = [Math.max(0, cmd - 1), Math.max(0, atk - 1), hp - 1];

      await cast(session, 'dark-seed', spaceAt(session, LEFT));
      expect(here.map(statsOf)).toEqual([debuffed, debuffed]);
      for (const other of others) expect(statsOf(other)).toEqual([cmd, atk, hp]);

      await nextTurn(session);
      for (const enemy of here) expect(statsOf(enemy)).toEqual([cmd, atk, hp]);
    });

    it('destroys the enemies left without hp, once', async () => {
      const session = await start();
      const dying = await add(session, p2, LEFT, 0);
      const healthy = await add(session, p2, LEFT, 1);
      await hurt(dying, dying.maxHp - 1);
      const destroyed: string[] = [];
      session.game.on('card.after_destroy', event => {
        destroyed.push(event.data.card.id);
      });

      await cast(session, 'dark-seed', spaceAt(session, LEFT));

      expect(dying.location).toBe(CARD_LOCATIONS.DISCARD_PILE);
      expect(healthy.location).toBe(LEFT);
      expect(destroyed).toEqual([dying.id]);
    });

    it('stacks, and destroys an enemy that only the second one leaves without hp', async () => {
      const session = await start();
      const enemy = await add(session, p2, LEFT, 0);
      await hurt(enemy, enemy.maxHp - 2);

      await cast(session, 'dark-seed', spaceAt(session, LEFT));
      expect(enemy.remainingHp).toBe(1);
      await cast(session, 'dark-seed', spaceAt(session, LEFT));

      expect(enemy.location).toBe(CARD_LOCATIONS.DISCARD_PILE);
    });

    it('needs an enemy at a battlefield', async () => {
      const session = await start();
      const spell = await session.addCardToHand<SpellCard>(p1, 'dark-seed');
      await giveInitiativeTo(session, p1);
      await add(session, p1, LEFT, 0);
      await add(session, p2, 'base', 0);
      expect(spell.canPlay()).toBe(false);

      await add(session, p2, LEFT, 0);
      expect(spell.canPlay()).toBe(true);
    });

    it('makes the AI pick the battlefield where it destroys an enemy', async () => {
      const session = await start();
      await add(session, p2, LEFT, 0);
      const dying = await add(session, p2, RIGHT, 0);
      await hurt(dying, dying.maxHp - 1);

      await castWithAI(session, 'dark-seed');

      expect(dying.location).toBe(CARD_LOCATIONS.DISCARD_PILE);
    });
  });

  describe('Darkfire Sacrifice', () => {
    it('destroys an ally and gives 4 mana', async () => {
      const session = await start({ payMana: true });
      const ally = await add(session, p1, 'base', 0);
      session.player1.manaManager.set(1);

      await cast(session, 'darkfire-sacrifice', ally);

      expect(ally.location).toBe(CARD_LOCATIONS.DISCARD_PILE);
      expect(session.player1.mana).toBe(4);
    });

    it('is only worth it for the AI when it has cards to spend the mana on', async () => {
      const session = await start({ payMana: true });
      await add(session, p1, 'base', 0, 'wraithling');
      for (const card of [...session.player1.cardManager.hand]) await card.discard();
      session.player1.manaManager.set(3);
      expect(await evaluatePlay(session, 'darkfire-sacrifice')).toBeLessThan(0);

      await session.addCardToHand(p1, 'furiosa');
      expect(await evaluatePlay(session, 'darkfire-sacrifice')).toBeGreaterThan(0);
    });
  });

  describe('Dark Transformation', () => {
    it('destroys the enemy and summons a Wraithling in front of it', async () => {
      const session = await start();
      const enemy = await add(session, p2, RIGHT, 1);

      await cast(session, 'dark-transformation', enemy);

      expect(enemy.location).toBe(CARD_LOCATIONS.DISCARD_PILE);
      expect(wraithlingsAt(session, RIGHT).map(m => m.position!.index)).toEqual([1]);
    });

    it('uses another space of that battlefield when the one in front is taken', async () => {
      const session = await start();
      const enemy = await add(session, p2, RIGHT, 1);
      await add(session, p1, RIGHT, 1);

      await cast(session, 'dark-transformation', enemy);
      expect(wraithlingsAt(session, RIGHT)).toHaveLength(1);
    });

    it('still destroys the enemy when that side of the battlefield is full', async () => {
      const session = await start();
      const enemy = await add(session, p2, RIGHT, 1);
      for (const index of [0, 1, 2]) await add(session, p1, RIGHT, index);

      await cast(session, 'dark-transformation', enemy);
      expect(enemy.location).toBe(CARD_LOCATIONS.DISCARD_PILE);
      expect(session.player1.minions).toHaveLength(3);
    });
  });

  describe('Daemonic Lure', () => {
    it('damages the enemy, then moves it to the chosen space of its side', async () => {
      const session = await start();
      const enemy = await add(session, p2, LEFT, 0);

      await cast(session, 'daemonic-lure', enemy, spaceAt(session, RIGHT, 2, p2));

      expect(damageTaken(enemy)).toBe(1);
      expect(enemy.position).toBe(spaceAt(session, RIGHT, 2, p2));
    });

    it('does not move an enemy it destroyed', async () => {
      const session = await start();
      const enemy = await add(session, p2, LEFT, 0, 'wraithling');

      await cast(session, 'daemonic-lure', enemy, spaceAt(session, 'base', 0, p2));

      expect(enemy.location).toBe(CARD_LOCATIONS.DISCARD_PILE);
      expect(session.player2.minions).toHaveLength(0);
    });

    it('makes the AI send a ready enemy back to its base', async () => {
      const session = await start();
      const enemy = await add(session, p2, LEFT, 0, 'black-solus');
      const [target, spaceId] = await castWithAI(session, 'daemonic-lure');

      expect(target).toBe(enemy.id);
      expect(session.player2.boardSide.base.map(space => space.id)).toContain(spaceId);
    });
  });

  describe('Consuming Rebirth', () => {
    it('brings the ally back at the end of the turn, undamaged, with +1/+1/+1', async () => {
      const session = await start();
      const ally = await add(session, p1, LEFT, 0);
      const [cmd, atk, hp] = statsOf(ally);
      await hurt(ally, 2);

      await cast(session, 'consuming-rebirth', ally);
      expect(ally.location).toBe(CARD_LOCATIONS.DISCARD_PILE);

      await nextTurn(session);
      expect(ally.location).toBe(CARD_LOCATIONS.BASE);
      expect(statsOf(ally)).toEqual([cmd + 1, atk + 1, hp + 1]);
      expect(ally.remainingHp).toBe(hp + 1);
      expect(ally.isExhausted).toBe(false);

      // only once, and the buff stays
      await nextTurn(session);
      expect(statsOf(ally)).toEqual([cmd + 1, atk + 1, hp + 1]);
      await ally.destroy(ally);
      await nextTurn(session);
      expect(ally.location).toBe(CARD_LOCATIONS.DISCARD_PILE);
      expect(statsOf(ally)).toEqual([cmd, atk, hp]);
    });

    it('does nothing if the minion left the discard pile', async () => {
      const session = await start();
      const ally = await add(session, p1, LEFT, 0);
      await cast(session, 'consuming-rebirth', ally);
      await ally.sendToBanishPile();

      await nextTurn(session);
      expect(ally.location).toBe(CARD_LOCATIONS.BANISH_PILE);
    });

    it('brings Gibbet back before it pays for its own return', async () => {
      const session = await start();
      const gibbet = await add(session, p1, LEFT, 0, 'gibbet');
      await cast(session, 'consuming-rebirth', gibbet);
      const spend = vi.spyOn(session.player1.manaManager, 'spend');
      session.player1.manaManager.set(5);

      await nextTurn(session);

      expect(gibbet.location).toBe(CARD_LOCATIONS.BASE);
      expect(gibbet.atk).toBe(gibbet.blueprint.atk + 1);
      expect(spend).not.toHaveBeenCalled();
    });

    it('is worth more for the AI on an ally about to be destroyed', async () => {
      const session = await start();
      const ally = await add(session, p1, LEFT, 0);
      await hurt(ally, ally.maxHp - 1);
      const safe = await evaluatePlay(session, 'consuming-rebirth');

      await add(session, p2, LEFT, 0, 'black-solus');
      expect(await evaluatePlay(session, 'consuming-rebirth')).toBeGreaterThan(safe);
    });
  });

  describe('Breath of the Unborn', () => {
    it('damages the enemies and fully heals the allies at the chosen battlefield', async () => {
      const session = await start();
      const ally = await add(session, p1, LEFT, 0);
      const allyElsewhere = await add(session, p1, RIGHT, 0);
      const enemies = [await add(session, p2, LEFT, 0), await add(session, p2, LEFT, 1)];
      const enemyElsewhere = await add(session, p2, RIGHT, 0);
      await hurt(ally, 3);
      await hurt(allyElsewhere, 3);

      await cast(session, 'breath-of-the-unborn', spaceAt(session, LEFT));

      expect(enemies.map(damageTaken)).toEqual([2, 2]);
      expect(damageTaken(enemyElsewhere)).toBe(0);
      expect(damageTaken(ally)).toBe(0);
      expect(damageTaken(allyElsewhere)).toBe(3);
    });
  });

  describe('Grasp of Agony', () => {
    it('makes the enemy Vulnerable, and damage its allies there when it dies', async () => {
      const session = await start();
      const enemy = await add(session, p2, LEFT, 0);
      const near = await add(session, p2, LEFT, 2);
      const far = await add(session, p2, RIGHT, 0);
      const ally = await add(session, p1, LEFT, 0);

      await cast(session, 'grasp-of-agony', enemy);
      await hurt(enemy, 1);
      expect(damageTaken(enemy)).toBe(2);

      await hurt(enemy, 1);
      expect(enemy.location).toBe(CARD_LOCATIONS.DISCARD_PILE);
      expect([near, far, ally].map(damageTaken)).toEqual([2, 0, 0]);
    });

    it('stacks', async () => {
      const session = await start();
      const enemy = await add(session, p2, LEFT, 0);
      const near = await add(session, p2, LEFT, 1, 'black-solus');

      await cast(session, 'grasp-of-agony', enemy);
      await cast(session, 'grasp-of-agony', enemy);
      expect(enemy.modifiers.get(VulnerableModifier)?.stacks).toBe(2);

      await enemy.destroy(enemy);
      expect(damageTaken(near)).toBe(4);
    });

    it('destroys two grasped enemies once each', async () => {
      const session = await start();
      const first = await add(session, p2, LEFT, 0);
      const second = await add(session, p2, LEFT, 1);
      const third = await add(session, p2, LEFT, 2, 'black-solus');
      await cast(session, 'grasp-of-agony', first);
      await cast(session, 'grasp-of-agony', second);
      await hurt(second, 1);

      await first.destroy(first);

      expect([first, second].map(minion => minion.location)).toEqual([
        CARD_LOCATIONS.DISCARD_PILE,
        CARD_LOCATIONS.DISCARD_PILE
      ]);
      expect(damageTaken(third)).toBe(4);
    });

    it('is gone once the minion leaves the board', async () => {
      const session = await start();
      const enemy = await add(session, p2, LEFT, 0);
      const near = await add(session, p2, LEFT, 1);
      await cast(session, 'grasp-of-agony', enemy);
      await enemy.addToHand();

      await enemy.playImmediatelyAt(spaceAt(session, LEFT, 0, p2), {
        shouldExhaust: false
      });
      await enemy.destroy(enemy);
      expect(damageTaken(near)).toBe(0);
    });

    it('makes destroying the enemy worth more for the AI', async () => {
      const session = await start();
      const enemy = await add(session, p2, LEFT, 0);
      await add(session, p2, LEFT, 1);
      const before = evaluateDestroy(session.game, session.player1, enemy);

      await cast(session, 'grasp-of-agony', enemy);
      expect(evaluateDestroy(session.game, session.player1, enemy)).toBeGreaterThan(
        before
      );
    });
  });

  const influenceOf = (session: TestSession) => [
    session.player1.boardSide.leftBattlefield.commandmentScore,
    session.player2.boardSide.leftBattlefield.commandmentScore
  ];

  const addToDiscard = async (session: TestSession, blueprintId: string) => {
    const card = await session.addCardToHand<MinionCard>(p1, blueprintId);
    await card.sendToDiscardPile();
    return card;
  };

  describe('Shadow Blossom', () => {
    it('hits 3 times, the same minion or different ones', async () => {
      const session = await start();
      const ally = await add(session, p1, 'base', 0);
      const enemy = await add(session, p2, LEFT, 0);
      await cast(session, 'shadow-blossom', enemy, ally, enemy);
      expect([ally, enemy].map(damageTaken)).toEqual([1, 2]);
    });

    it.each([
      ['cancelling', { type: 'cancelInteraction', payload: { playerId: p1 } }],
      ['running out of time', { type: 'interactionTimeout', payload: { playerId: p1 } }]
    ] as const)('stops after a hit when %s', async (_name, input) => {
      const session = await start();
      const enemy = await add(session, p2, LEFT, 0);
      const spell = await session.addCardToHand<SpellCard>(p1, 'shadow-blossom');
      await giveInitiativeTo(session, p1);
      const playing = session.declarePlay(p1, spell.id);
      const selection = await waitForSelection(session, undefined);
      await session.dispatch({
        type: 'selectCardOnBoard',
        payload: { playerId: p1, cardId: enemy.id }
      });
      await waitForSelection(session, selection);
      await session.dispatch(input);
      await playing;
      expect(damageTaken(enemy)).toBe(1);
      expect(spell.location).toBe(CARD_LOCATIONS.DISCARD_PILE);
      expect(session.interaction.state).toBe(INTERACTION_STATES.IDLE);
    });

    it('stops when there is no minion left', async () => {
      const session = await start();
      const enemy = await add(session, p2, LEFT, 0, 'wraithling');
      await cast(session, 'shadow-blossom', enemy);
      expect(enemy.location).toBe(CARD_LOCATIONS.DISCARD_PILE);
    });

    it('makes the AI split the hits to destroy the most, and spare its allies', async () => {
      const session = await start();
      await add(session, p1, LEFT, 0, 'wraithling');
      const healthy = await add(session, p2, LEFT, 0);
      const first = await add(session, p2, LEFT, 1);
      const second = await add(session, p2, LEFT, 2);
      await hurt(first, 2);
      await hurt(second, 3);
      const picked = await castWithAI(session, 'shadow-blossom');
      expect(picked.sort()).toEqual([first.id, first.id, second.id].sort());
      expect(damageTaken(healthy)).toBe(0);
    });
  });

  describe('Corporeal Cadence', () => {
    it('damages a minion and readies it, ally or enemy', async () => {
      const session = await start();
      const ally = await add(session, p1, LEFT, 0);
      const enemy = await add(session, p2, LEFT, 0);
      for (const minion of [ally, enemy]) {
        await minion.exhaust();
        await cast(session, 'corporeal-cadence', minion);
        expect(damageTaken(minion)).toBe(2);
        expect(minion.isExhausted).toBe(false);
      }
    });

    it('destroys a minion with 2 Health or less', async () => {
      const session = await start();
      const enemy = await add(session, p2, LEFT, 0);
      await hurt(enemy, 2);
      await cast(session, 'corporeal-cadence', enemy);
      expect(enemy.location).toBe(CARD_LOCATIONS.DISCARD_PILE);
    });

    it('makes the AI ready an ally that survives it, or finish off an enemy', async () => {
      const session = await start();
      const ally = await add(session, p1, LEFT, 0, 'lilithe-blightchaser');
      const frail = await add(session, p1, LEFT, 1, 'wraithling');
      const enemy = await add(session, p2, LEFT, 0, 'lilithe-blightchaser');
      for (const minion of [ally, frail, enemy]) await minion.exhaust();
      expect(await castWithAI(session, 'corporeal-cadence')).toEqual([ally.id]);

      await hurt(enemy, 3);
      expect(await castWithAI(session, 'corporeal-cadence')).toEqual([enemy.id]);
    });
  });

  describe('Deathfire Crescendo', () => {
    it('is cast again as long as it kills a minion there', async () => {
      const session = await start();
      const ally = await add(session, p1, LEFT, 0, 'wraithling');
      const enemies = await Promise.all(
        [0, 1, 2].map(index => add(session, p2, LEFT, index))
      );
      const away = await add(session, p2, RIGHT, 0, 'wraithling');
      await hurt(enemies[0], 2);
      await cast(session, 'deathfire-crescendo', spaceAt(session, LEFT));
      // the Wraithling dies first, then the 2 Health enemy, then nobody
      expect(ally.isOnBoard).toBe(false);
      expect(enemies[0].isOnBoard).toBe(false);
      expect(enemies.slice(1).map(damageTaken)).toEqual([3, 3]);
      expect(away.isOnBoard).toBe(true);
    });

    it('stops when nobody dies', async () => {
      const session = await start();
      const ally = await add(session, p1, LEFT, 0);
      const enemy = await add(session, p2, LEFT, 0);
      await hurt(enemy, 2);
      await cast(session, 'deathfire-crescendo', spaceAt(session, LEFT));
      expect([ally, enemy].map(damageTaken)).toEqual([1, 3]);
    });

    it('makes an ally Shadow Watcher grow only once it is over', async () => {
      const session = await start();
      const watcher = await add(session, p1, LEFT, 0, 'shadow-watcher');
      await add(session, p1, LEFT, 1, 'wraithling');
      await cast(session, 'deathfire-crescendo', spaceAt(session, LEFT));
      expect(watcher.isOnBoard).toBe(false);
    });

    it('makes the AI see the whole chain', async () => {
      const session = await start();
      for (const [index, damage] of [3, 2, 1].entries()) {
        await hurt(await add(session, p2, LEFT, index), damage);
        await add(session, p2, RIGHT, index);
      }
      expect(await evaluatePlay(session, 'deathfire-crescendo')).toBeGreaterThan(0);
      await castWithAI(session, 'deathfire-crescendo');
      expect(
        session.player2.minions.filter(minion => minion.location === LEFT)
      ).toHaveLength(0);
    });
  });

  describe('Nether Summoning', () => {
    it('puts a minion costing up to 2 more in the place of the destroyed one, ready', async () => {
      const session = await start();
      const sacrifice = await add(session, p1, LEFT, 1, 'wraithling');
      const watcher = await addToDiscard(session, 'shadow-watcher');
      await addToDiscard(session, 'furiosa');
      await cast(session, 'nether-summoning', sacrifice);
      expect(sacrifice.location).toBe(CARD_LOCATIONS.DISCARD_PILE);
      expect(spaceAt(session, LEFT, 1).card?.id).toBe(watcher.id);
      expect(watcher.isExhausted).toBe(false);
    });

    it('lets the player choose, and never brings back the destroyed minion', async () => {
      const session = await start();
      const sacrifice = await add(session, p1, LEFT, 0, 'shadow-watcher');
      await addToDiscard(session, 'wraithling');
      const best = await addToDiscard(session, 'klaxon');
      expect(await castWithAI(session, 'nether-summoning')).toHaveLength(2);
      expect(spaceAt(session, LEFT, 0).card?.id).toBe(best.id);
      expect(sacrifice.location).toBe(CARD_LOCATIONS.DISCARD_PILE);
    });

    it('needs something to summon', async () => {
      const session = await start();
      await add(session, p1, LEFT, 0, 'wraithling');
      const spell = await session.addCardToHand<SpellCard>(p1, 'nether-summoning');
      await addToDiscard(session, 'furiosa');
      expect(spell.canPlay()).toBe(false);
      await addToDiscard(session, 'shadow-watcher');
      expect(spell.canPlay()).toBe(true);
    });
  });

  describe('Void Steal', () => {
    it('moves 1 influence from each enemy to the ally facing it, this turn only', async () => {
      const session = await start();
      const ally = await add(session, p1, LEFT, 0, 'klaxon');
      const enemy = await add(session, p2, LEFT, 0, 'klaxon');
      const alone = await add(session, p1, LEFT, 1, 'klaxon');
      const unopposed = await add(session, p2, LEFT, 2, 'klaxon');
      const away = await add(session, p2, RIGHT, 0, 'klaxon');
      await add(session, p1, RIGHT, 0, 'klaxon');
      const influences = () =>
        [ally, enemy, alone, unopposed, away].map(minion => minion.commandment);

      await cast(session, 'void-steal', spaceAt(session, LEFT));
      expect(influences()).toEqual([3, 1, 2, 2, 2]);
      await cast(session, 'void-steal', spaceAt(session, LEFT));
      expect(influences()).toEqual([4, 0, 2, 2, 2]);
      await nextTurn(session);
      expect(influences()).toEqual([2, 2, 2, 2, 2]);
    });

    it('needs an ally facing an enemy with influence to steal', async () => {
      const session = await start();
      const spell = await session.addCardToHand<SpellCard>(p1, 'void-steal');
      await add(session, p1, LEFT, 0, 'klaxon');
      await add(session, p2, LEFT, 1, 'klaxon');
      await add(session, p1, RIGHT, 0, 'klaxon');
      await add(session, p2, RIGHT, 0, 'egg');
      expect(spell.canPlay()).toBe(false);
      await add(session, p2, LEFT, 0, 'klaxon');
      expect(spell.canPlay()).toBe(true);
    });

    it('is only worth it for the AI while the minions can still score', async () => {
      const session = await start();
      const ally = await add(session, p1, LEFT, 0, 'klaxon');
      const enemy = await add(session, p2, LEFT, 0, 'klaxon');
      expect(await evaluatePlay(session, 'void-steal')).toBeGreaterThan(0);
      await ally.exhaust();
      await enemy.exhaust();
      expect(await evaluatePlay(session, 'void-steal')).toBeLessThanOrEqual(0);
    });
  });

  describe('Shadow Nova', () => {
    it('turns the influence there into damage to all enemies there', async () => {
      const session = await start();
      const ally = await add(session, p1, LEFT, 0);
      const enemies = await Promise.all(
        [0, 1].map(index => add(session, p2, LEFT, index))
      );
      const away = await add(session, p2, RIGHT, 0);
      await session.player1.boardSide.leftBattlefield.gainScore(3);
      await session.player2.boardSide.leftBattlefield.gainScore(4);
      await cast(session, 'shadow-nova', spaceAt(session, LEFT));
      expect(influenceOf(session)).toEqual([0, 4]);
      expect([...enemies, ally, away].map(damageTaken)).toEqual([3, 3, 0, 0]);
    });

    it('needs influence, and the AI does not waste it', async () => {
      const session = await start();
      const spell = await session.addCardToHand<SpellCard>(p1, 'shadow-nova');
      expect(spell.canPlay()).toBe(false);
      await session.player1.boardSide.leftBattlefield.gainScore(4);
      expect(spell.canPlay()).toBe(true);
      expect(await evaluatePlay(session, 'shadow-nova')).toBeLessThanOrEqual(0);
      await session.player2.boardSide.leftBattlefield.gainScore(9);
      await add(session, p2, LEFT, 0);
      await add(session, p2, LEFT, 1);
      expect(await evaluatePlay(session, 'shadow-nova')).toBeGreaterThan(0);
    });
  });
});
