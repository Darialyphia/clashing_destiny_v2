import { afterEach, describe, expect, it, vi } from 'vitest';
import { AIMoveEvaluator } from '../../src/ai/ai-move-evaluator';
import {
  evaluateMinionScoringReward,
  evaluateStun,
  getCommandmentAt
} from '../../src/ai/evaluation';
import { defaultAIMinion } from '../../src/ai/hint-personas';
import { CARD_LOCATIONS } from '../../src/card/card.enums';
import type { BoardSpace } from '../../src/board/board-space.entity';
import type { SpellCard } from '../../src/card/entities/spell.entity';
import type { MinionCard } from '../../src/card/entities/minion.entity';
import { GAME_PHASES, INTERACTION_STATES } from '../../src/game/game.enums';
import { DoubleAttackModifier } from '../../src/modifier/modifiers/double-attack.modifier';
import { OnMoveModifier } from '../../src/modifier/modifiers/on-move.modifier';
import { StealthModifier } from '../../src/modifier/modifiers/stealth.modifier';
import { ShieldModifier } from '../../src/modifier/modifiers/shield.modifier';
import { StunnedModifier } from '../../src/modifier/modifiers/stunned.modifier';
import { AbilityDamage } from '../../src/utils/damage';
import { deckOf, makeTestMinion } from '../helpers/test-cards';
import { TEST_PLAYER_IDS, TestSession, type TestPlayerId } from '../helpers/test-session';

const p1 = TEST_PLAYER_IDS.player1;
const p2 = TEST_PLAYER_IDS.player2;
const LEFT = CARD_LOCATIONS.LEFT_BATTLEFIELD;
const RIGHT = CARD_LOCATIONS.RIGHT_BATTLEFIELD;
const WALLS = ['ice-barrier', 'frigid-spines', 'frost-well'];

const filler = makeTestMinion({ id: 'test-filler', manaSupply: 2, maxHp: 4 });

const isMainPhase = (snapshot: any) =>
  snapshot.kind === 'state' && snapshot.state.phase.state === GAME_PHASES.MAIN;

describe('Vanar minions', () => {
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

  const addMinion = (
    session: TestSession,
    playerId: TestPlayerId,
    blueprintId: string,
    index: number,
    zone: 'base' | typeof LEFT | typeof RIGHT = LEFT
  ) =>
    session.addMinionToBoard(playerId, blueprintId, zone, index) as Promise<MinionCard>;

  const giveInitiativeTo = async (session: TestSession, playerId: TestPlayerId) => {
    const current = session.game.turnSystem.initiativePlayer;
    if (current.id !== playerId) await session.pass(current.id as TestPlayerId);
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

  const passToNextTurn = async (session: TestSession) => {
    const turn = session.game.turnSystem.elapsedTurns;
    const first = session.game.turnSystem.initiativePlayer;
    await session.pass(first.id as TestPlayerId);
    await session.pass(first.opponent.id as TestPlayerId);
    await session.waitForSnapshot(
      snapshot =>
        isMainPhase(snapshot) && session.game.turnSystem.elapsedTurns === turn + 1
    );
  };

  describe('Wall', () => {
    it.each(WALLS)('%s cannot move, attack or score', async id => {
      const session = await start();
      const wall = await addMinion(session, p1, id, 0);
      const ally = await addMinion(session, p1, filler.id, 1);
      const enemy = await addMinion(session, p2, filler.id, 1);
      await giveInitiativeTo(session, p1);

      expect(ally.canMoveManually).toBe(true);
      expect(ally.canScore).toBe(true);
      expect(wall.canMoveManually).toBe(false);
      expect(wall.canScore).toBe(false);
      expect(ally.potentialAttackTargets).toContain(enemy);
      expect(wall.canAttackManually(enemy)).toBe(false);
      expect(wall.potentialAttackTargets).toEqual([]);
    });

    it('can still be moved by an effect', async () => {
      const session = await start();
      const wall = await addMinion(session, p1, 'frigid-spines', 0);

      await wall.move('base', 0);

      expect(wall.location).toBe(CARD_LOCATIONS.BASE);
    });

    it.each(WALLS)('%s is destroyed at the start of the turn', async id => {
      const session = await start();
      const wall = await addMinion(session, p1, id, 0);
      const enemy = await addMinion(session, p2, filler.id, 0);

      await passToNextTurn(session);

      expect(wall.location).toBe(CARD_LOCATIONS.DISCARD_PILE);
      // On Destroyed triggers, and its aura left with it
      expect(enemy.modifiers.has(StunnedModifier)).toBe(id === 'ice-barrier');
      await vi.waitFor(() =>
        expect(enemy.modifiers.has('frost-well-blocked')).toBe(false)
      );
    });
  });

  describe('Ice Barrier', () => {
    it('stuns only the enemy in front of it when destroyed', async () => {
      const session = await start();
      const barrier = await addMinion(session, p1, 'ice-barrier', 0);
      const inFront = await addMinion(session, p2, filler.id, 0);
      const other = await addMinion(session, p2, filler.id, 1);

      await barrier.takeDamage(other, new AbilityDamage(2));

      expect(barrier.location).toBe(CARD_LOCATIONS.DISCARD_PILE);
      expect(inFront.modifiers.has(StunnedModifier)).toBe(true);
      expect(other.modifiers.has(StunnedModifier)).toBe(false);
    });

    it('does nothing with no enemy in front of it', async () => {
      const session = await start();
      const barrier = await addMinion(session, p1, 'ice-barrier', 0);
      const other = await addMinion(session, p2, filler.id, 1);

      await barrier.takeDamage(other, new AbilityDamage(2));

      expect(other.modifiers.has(StunnedModifier)).toBe(false);
    });
  });

  describe('Frigid Spines', () => {
    const moveEnemy = async (session: TestSession, enemy: MinionCard, index: number) => {
      await giveInitiativeTo(session, p2);
      await session.move(p2, enemy.id, LEFT, index);
    };

    it('attacks an enemy that moves in front of it, without using an action', async () => {
      const session = await start();
      const spines = await addMinion(session, p1, 'frigid-spines', 0);
      const enemy = await addMinion(session, p2, filler.id, 0, BASE);

      await moveEnemy(session, enemy, 0);

      expect(enemy.remainingHp).toBe(2);
      expect(spines.remainingHp).toBe(1);
      expect(spines.isExhausted).toBe(true);
      expect(enemy.isExhausted).toBe(false);
      expect(session.game.combatSystem.isCombatOngoing).toBe(false);
      expect(session.game.turnSystem.initiativePlayer.id).toBe(p1);
    });

    it('ignores enemies moving elsewhere, and allies', async () => {
      const session = await start();
      const spines = await addMinion(session, p1, 'frigid-spines', 0);
      const enemy = await addMinion(session, p2, filler.id, 0, BASE);
      const ally = await addMinion(session, p1, filler.id, 0, BASE);

      await moveEnemy(session, enemy, 1);
      await ally.move(LEFT, 1);

      expect(enemy.remainingHp).toBe(4);
      expect(ally.remainingHp).toBe(4);
      expect(spines.isExhausted).toBe(false);
    });

    it('does not attack while exhausted', async () => {
      const session = await start();
      const spines = await addMinion(session, p1, 'frigid-spines', 0);
      const enemy = await addMinion(session, p2, filler.id, 0, BASE);
      await spines.exhaust();

      await moveEnemy(session, enemy, 0);

      expect(enemy.location).toBe(LEFT);
      expect(enemy.remainingHp).toBe(4);
    });

    it('does not retaliate while exhausted', async () => {
      const session = await start();
      const spines = await addMinion(session, p1, 'frigid-spines', 0);
      const enemy = await addMinion(session, p2, filler.id, 0);
      await spines.exhaust();

      await attack(session, enemy, spines);

      expect(spines.remainingHp).toBe(1);
      expect(enemy.remainingHp).toBe(4);
    });
  });

  describe('Frost Well', () => {
    it('keeps only the minion in front of it from scoring, until it leaves', async () => {
      const session = await start();
      const well = await addMinion(session, p1, 'frost-well', 0);
      const inFront = await addMinion(session, p2, filler.id, 0);
      const other = await addMinion(session, p2, filler.id, 1);
      await giveInitiativeTo(session, p2);

      expect(inFront.canScore).toBe(false);
      expect(inFront.canMoveManually).toBe(true);
      expect(other.canScore).toBe(true);

      await well.takeDamage(other, new AbilityDamage(1));

      // a disabled aura takes back what it gave without being awaited
      await vi.waitFor(() => expect(inFront.canScore).toBe(true));
    });

    it('does not keep a minion that moves away from scoring', async () => {
      const session = await start();
      await addMinion(session, p1, 'frost-well', 0);
      const enemy = await addMinion(session, p2, filler.id, 0);
      await enemy.move(RIGHT, 0);
      await giveInitiativeTo(session, p2);

      await vi.waitFor(() => expect(enemy.canScore).toBe(true));
    });

    it('is known by the AI to hold back the influence in front of it', async () => {
      const session = await start();
      await addMinion(session, p1, 'frost-well', 0);
      const inFront = await addMinion(session, p2, filler.id, 0);
      const other = await addMinion(session, p2, filler.id, 1);
      const influenceOf = (minion: MinionCard) =>
        getCommandmentAt(session.game, minion.player, minion, LEFT);

      expect(influenceOf(inFront)).toBe(0);
      expect(influenceOf(other)).toBe(other.commandment);
    });

    it('has to be attacked first', async () => {
      const session = await start();
      const well = await addMinion(session, p1, 'frost-well', 0);
      const ally = await addMinion(session, p1, filler.id, 1);
      const enemy = await addMinion(session, p2, filler.id, 0);
      await giveInitiativeTo(session, p2);

      expect(ally.canBeAttacked(enemy)).toBe(false);
      expect(well.canBeAttacked(enemy)).toBe(true);
    });
  });

  describe('Wall spells', () => {
    const waitForSpaceSelection = (session: TestSession, selectedCount = 0) =>
      vi.waitFor(() => {
        const { state, ctx } = session.game.interaction.getContext() as any;
        expect(state).toBe(INTERACTION_STATES.SELECTING_SPACE_ON_BOARD);
        expect(ctx.selectedSpaces).toHaveLength(selectedCount);
      });

    const cast = async (session: TestSession, spellId: string, spaces: BoardSpace[]) => {
      const spell = await session.addCardToHand<SpellCard>(p1, spellId);
      await giveInitiativeTo(session, p1);
      const playing = session.declarePlay(p1, spell.id);
      for (const [index, space] of spaces.entries()) {
        await waitForSpaceSelection(session, index);
        await session.dispatch({
          type: 'selectSpaceOnBoard',
          payload: { playerId: p1, id: space.id }
        });
      }
      await playing;
      expect(spell.location).toBe(CARD_LOCATIONS.DISCARD_PILE);
    };

    it.each([
      ['bonechill-barrier', 'ice-barrier'],
      ['blazing-spines', 'frigid-spines'],
      ['gravity-well', 'frost-well']
    ])(
      '%s summons 2 ready walls, each for the owner of its space',
      async (id, wallId) => {
        const session = await start();
        const mine = session.getBoardSpace(p1, LEFT, 1);
        const theirs = session.getBoardSpace(p2, LEFT, 2);

        await cast(session, id, [mine, theirs]);

        for (const [space, playerId] of [
          [mine, p1],
          [theirs, p2]
        ] as const) {
          const wall = space.card as MinionCard;
          expect(wall.blueprintId).toBe(wallId);
          expect(wall.player.id).toBe(playerId);
          expect(wall.isExhausted).toBe(false);
        }
      }
    );

    it('cannot pick the same space twice, nor an occupied one', async () => {
      const session = await start();
      await addMinion(session, p2, filler.id, 0);
      const spell = await session.addCardToHand<SpellCard>(p1, 'bonechill-barrier');
      void session.declarePlay(p1, spell.id);
      await waitForSpaceSelection(session);
      const space = session.getBoardSpace(p2, LEFT, 1);
      await session.dispatch({
        type: 'selectSpaceOnBoard',
        payload: { playerId: p1, id: space.id }
      });
      await waitForSpaceSelection(session, 1);

      const { ctx } = session.game.interaction.getContext() as any;
      expect(ctx.elligibleSpaces).not.toContain(space);
      expect(ctx.elligibleSpaces).not.toContain(session.getBoardSpace(p2, LEFT, 0));
    });

    it('summons a single wall when there is a single space left', async () => {
      const session = await start();
      const last = session.getBoardSpace(p2, LEFT, 0);
      for (const space of session.game.boardSystem.boardSpaces) {
        if (space.equals(last) || !space.isEmpty) continue;
        await session.addMinionToBoard(
          space.player.id as TestPlayerId,
          filler.id,
          space.position.zone,
          space.position.index
        );
      }

      await cast(session, 'gravity-well', [last]);

      expect((last.card as MinionCard).blueprintId).toBe('frost-well');
    });

    it('keeps enemy minions out of a battlefield they would score at', async () => {
      const session = await start();
      const enemy = await addMinion(session, p2, filler.id, 0, BASE);
      await addMinion(session, p2, filler.id, 0);
      await cast(session, 'bonechill-barrier', [
        session.getBoardSpace(p2, LEFT, 1),
        session.getBoardSpace(p2, LEFT, 2)
      ]);

      expect(enemy.potentialMoveTargets.some(space => space.position.zone === LEFT)).toBe(
        false
      );
    });

    it('makes the AI fill the enemy side to deny a battlefield', async () => {
      const session = await start();
      await addMinion(session, p2, filler.id, 0);
      await addMinion(session, p2, 'silithar-elder', 0, BASE);
      const picked = await castAsAI(session, 'bonechill-barrier');

      expect(picked.sort()).toEqual(
        [1, 2].map(index => session.getBoardSpace(p2, LEFT, index).id).sort()
      );
    });

    const castAsAI = async (session: TestSession, spellId: string) => {
      const ai = new AIMoveEvaluator(session.game, p1);
      const spell = await session.addCardToHand<SpellCard>(p1, spellId);
      await giveInitiativeTo(session, p1);
      const playing = session.declarePlay(p1, spell.id);
      const picked: string[] = [];
      for (const index of [0, 1]) {
        await waitForSpaceSelection(session, index);
        const [{ input }] = ai.getPossibleMoves();
        picked.push((input.payload as { id: string }).id);
        await session.dispatch(input);
      }
      await playing;
      return picked;
    };
  });

  const BASE = CARD_LOCATIONS.BASE;

  const waitForState = (session: TestSession, state: string) =>
    vi.waitFor(() => {
      expect(session.game.interaction.getState()).toBe(state);
      // the state changes right before the game waits for the player: an input sent in between is not an answer
      expect(session.game.inputSystem.isPaused).toBe(true);
    });

  const answer = async (session: TestSession, choice: string) => {
    await waitForState(session, INTERACTION_STATES.ASK_QUESTION);
    await session.answerQuestion(p1, choice);
  };

  // plays a minion of player 1 in the base
  const play = async (
    session: TestSession,
    blueprintId: string,
    onEnter?: () => Promise<void>
  ) => {
    const card = await session.addCardToHand<MinionCard>(p1, blueprintId);
    await giveInitiativeTo(session, p1);
    const playing = session.declarePlay(p1, card.id);
    await waitForState(session, INTERACTION_STATES.SELECTING_SPACE_ON_BOARD);
    await session.dispatch({
      type: 'selectSpaceOnBoard',
      payload: { playerId: p1, id: session.getBoardSpace(p1, BASE, 5).id }
    });
    await onEnter?.();
    await playing;
    return card;
  };

  const engage = async (
    session: TestSession,
    minion: MinionCard,
    index: number,
    choice?: string
  ) => {
    await giveInitiativeTo(session, p1);
    const moving = session.move(p1, minion.id, LEFT, index);
    if (choice) await answer(session, choice);
    await moving;
  };

  const isStunned = (minion: MinionCard) => minion.modifiers.has(StunnedModifier);

  describe('Snow Chaser', () => {
    it('is reserved when destroyed at a battlefield with no allies there', async () => {
      const session = await start();
      const chaser = await addMinion(session, p1, 'snow-chaser', 0);
      await addMinion(session, p1, filler.id, 0, RIGHT);
      const enemy = await addMinion(session, p2, 'ancient-grove', 0);

      await attack(session, chaser, enemy);
      expect(chaser.location).toBe(CARD_LOCATIONS.RESERVE);
      expect(session.getCardsInReserve(p1)).toHaveLength(1);
      expect(chaser.player.cardManager.discardPile.has(chaser)).toBe(false);

      await passToNextTurn(session);
      expect(chaser.location).toBe(CARD_LOCATIONS.HAND);
      expect(chaser.remainingHp).toBe(chaser.maxHp);

      // it works again, and it did not stay exhausted by its attack
      await chaser.playImmediatelyAt(session.getBoardSpace(p1, LEFT, 0), {
        shouldExhaust: false
      });
      expect(chaser.isExhausted).toBe(false);
      await chaser.destroy(enemy);
      expect(chaser.location).toBe(CARD_LOCATIONS.RESERVE);
    });

    it.each(['with an ally there', 'in its base'])(
      'stays destroyed %s',
      async situation => {
        const session = await start();
        const isInBase = situation === 'in its base';
        const chaser = await addMinion(
          session,
          p1,
          'snow-chaser',
          0,
          isInBase ? BASE : LEFT
        );
        if (!isInBase) await addMinion(session, p1, filler.id, 1);
        const enemy = await addMinion(session, p2, filler.id, 0);

        await chaser.destroy(enemy);

        expect(chaser.location).toBe(CARD_LOCATIONS.DISCARD_PILE);
        expect(session.getCardsInReserve(p1)).toHaveLength(0);
      }
    );
  });

  describe('Glacial Elemental', () => {
    it('stuns only the enemy in front of it when it engages', async () => {
      const session = await start();
      const elemental = await addMinion(session, p1, 'ice-elemental', 0, BASE);
      const inFront = await addMinion(session, p2, filler.id, 0);
      const other = await addMinion(session, p2, filler.id, 1);

      await engage(session, elemental, 0);

      expect(isStunned(inFront)).toBe(true);
      expect(isStunned(other)).toBe(false);
    });
  });

  describe('Freeblade', () => {
    const stun = (session: TestSession, minion: MinionCard) =>
      minion.modifiers.add(new StunnedModifier(session.game, minion));

    it('is readied when a Stunned minion acts, wherever it is', async () => {
      const session = await start();
      const blade = await addMinion(session, p1, 'freeblade', 0);
      const enemy = await addMinion(session, p2, filler.id, 0, RIGHT);
      await stun(session, enemy);
      await blade.exhaust();

      await giveInitiativeTo(session, p2);
      await session.dispatch({
        type: 'score',
        payload: { playerId: p2, minionId: enemy.id }
      });

      await vi.waitFor(() => expect(enemy.isExhausted).toBe(true));
      expect(blade.isExhausted).toBe(false);
    });

    it('ignores minions that are not Stunned, or already exhausted', async () => {
      const session = await start();
      const blade = await addMinion(session, p1, 'freeblade', 0);
      const enemy = await addMinion(session, p2, filler.id, 0);
      await blade.exhaust();

      await enemy.exhaust();
      await stun(session, enemy);
      await enemy.exhaust();

      expect(blade.isExhausted).toBe(true);
    });

    it('does nothing in the base', async () => {
      const session = await start();
      const blade = await addMinion(session, p1, 'freeblade', 0, BASE);
      const enemy = await addMinion(session, p2, filler.id, 0);
      await stun(session, enemy);
      await blade.exhaust();

      await enemy.exhaust();

      expect(blade.isExhausted).toBe(true);
    });

    it('does not ready itself when it is the one that is Stunned', async () => {
      const session = await start();
      const blade = await addMinion(session, p1, 'freeblade', 0);
      await stun(session, blade);

      await blade.exhaust();

      expect(blade.isExhausted).toBe(true);
    });

    it('makes acting with a Stunned minion worth less for the AI of its opponent', async () => {
      const session = await start();
      const blade = await addMinion(session, p1, 'freeblade', 0);
      const enemy = await addMinion(session, p2, filler.id, 0);
      await stun(session, enemy);
      await blade.exhaust();
      await giveInitiativeTo(session, p2);
      const scoreValue = () => evaluateMinionScoringReward(session.game, enemy);
      const whileExhausted = scoreValue();

      await blade.wakeUp();

      expect(whileExhausted).toBeLessThan(scoreValue());
    });
  });

  describe('Hearth Sister', () => {
    const waitForSelection = async (session: TestSession) => {
      await waitForState(session, INTERACTION_STATES.SELECTING_CARDS_ON_BOARD);
      return (session.game.interaction.getContext() as any).ctx;
    };

    it('swaps positions with an ally', async () => {
      const session = await start();
      const ally = await addMinion(session, p1, filler.id, 1);
      const sister = await play(session, 'hearth-sister', async () => {
        await waitForSelection(session);
        await session.dispatch({
          type: 'selectCardOnBoard',
          payload: { playerId: p1, cardId: ally.id }
        });
      });

      expect(sister.position?.id).toBe(session.getBoardSpace(p1, LEFT, 1).id);
      expect(ally.position?.id).toBe(session.getBoardSpace(p1, BASE, 5).id);
    });

    it('can only pick an ally out of its base, and can be declined', async () => {
      const session = await start();
      const ally = await addMinion(session, p1, filler.id, 1);
      const inBase = await addMinion(session, p1, filler.id, 0, BASE);
      const enemy = await addMinion(session, p2, filler.id, 1);

      const sister = await play(session, 'hearth-sister', async () => {
        const ctx = await waitForSelection(session);
        const played = session.getBoardSpace(p1, BASE, 5).card;
        expect(
          [ally, inBase, enemy, played].map(card => ctx.isElligible(card, []))
        ).toEqual([true, false, false, false]);
        await session.cancelInteraction(p1);
      });

      expect(sister.location).toBe(BASE);
      expect(ally.location).toBe(LEFT);
    });

    it('asks nothing when there is no ally to swap with', async () => {
      const session = await start();
      await addMinion(session, p2, filler.id, 1);
      const sister = await play(session, 'hearth-sister');

      expect(sister.location).toBe(BASE);
      expect(session.game.interaction.getState()).toBe(INTERACTION_STATES.IDLE);
    });
  });

  describe('Fenrir Warmaster', () => {
    it('leaves a ready Ghost Wolf where it died', async () => {
      const session = await start();
      const fenrir = await addMinion(session, p1, 'fenrir-warmaster', 2);
      const enemy = await addMinion(session, p2, filler.id, 0);

      await fenrir.takeDamage(enemy, new AbilityDamage(3));

      const wolf = session.getBoardSpace(p1, LEFT, 2).card as MinionCard;
      expect(wolf.blueprintId).toBe('ghost-wolf');
      expect(wolf.isExhausted).toBe(false);
    });

    it('leaves it in the base when it dies there', async () => {
      const session = await start();
      const fenrir = await addMinion(session, p1, 'fenrir-warmaster', 2, BASE);

      await fenrir.takeDamage(fenrir, new AbilityDamage(3));

      const wolf = session.getBoardSpace(p1, BASE, 2).card as MinionCard;
      expect(wolf.blueprintId).toBe('ghost-wolf');
    });
  });

  describe('Sleet Dasher', () => {
    const stun = (session: TestSession, minion: MinionCard) =>
      minion.modifiers.add(new StunnedModifier(session.game, minion));

    it('is ready after destroying a stunned minion, but not another one', async () => {
      const session = await start();
      const dasher = await addMinion(session, p1, 'sleet-dasher', 0);
      const stunned = await addMinion(session, p2, filler.id, 0);
      const other = await addMinion(session, p2, filler.id, 1);
      await stun(session, stunned);

      await attack(session, dasher, stunned);
      expect(stunned.isAlive).toBe(false);
      expect(dasher.isExhausted).toBe(false);

      await attack(session, dasher, other);
      expect(other.isAlive).toBe(false);
      expect(dasher.isExhausted).toBe(true);
    });

    it('stays exhausted after attacking a stunned minion that survives', async () => {
      const session = await start();
      const dasher = await addMinion(session, p1, 'sleet-dasher', 0);
      const stunned = await addMinion(session, p2, filler.id, 0);
      await stun(session, stunned);
      await stunned.modifiers.add(new ShieldModifier(session.game, stunned));

      await attack(session, dasher, stunned);

      expect(stunned.isAlive).toBe(true);
      expect(isStunned(stunned)).toBe(true);
      expect(dasher.isExhausted).toBe(true);
    });
  });

  describe('Circulus', () => {
    // a spell without targets: any space plays it
    const castSpell = async (session: TestSession, onResolved?: () => Promise<void>) => {
      const spell = await session.addCardToHand<SpellCard>(p1, 'accumulonimbus');
      await giveInitiativeTo(session, p1);
      const playing = session.declarePlay(p1, spell.id);
      await waitForState(session, INTERACTION_STATES.SELECTING_SPACE_ON_BOARD);
      await session.dispatch({
        type: 'selectSpaceOnBoard',
        payload: { playerId: p1, id: session.getBoardSpace(p1, BASE, 5).id }
      });
      await onResolved?.();
      await playing;
    };

    const waitForCirculus = (session: TestSession) =>
      vi.waitFor(() => {
        const { state, ctx } = session.game.interaction.getContext() as any;
        expect(state).toBe(INTERACTION_STATES.SELECTING_SPACE_ON_BOARD);
        expect(ctx.elligibleSpaces).toHaveLength(5);
      });

    const summonAt = (session: TestSession, space: BoardSpace) => async () => {
      await waitForCirculus(session);
      await session.dispatch({
        type: 'selectSpaceOnBoard',
        payload: { playerId: p1, id: space.id }
      });
    };

    it.each([p1, p2])('summons an Ice Barrier for %s, once per turn', async owner => {
      const session = await start();
      await addMinion(session, p1, 'circulus', 0);
      const space = session.getBoardSpace(owner, LEFT, 1);

      await castSpell(session, summonAt(session, space));
      const barrier = space.card as MinionCard;
      expect(barrier.blueprintId).toBe('ice-barrier');
      expect(barrier.player.id).toBe(owner);

      // it does not ask anything the second time
      await castSpell(session);
      expect(session.game.interaction.getState()).toBe(INTERACTION_STATES.IDLE);
    });

    it('only offers spaces at its battlefield, and can be declined', async () => {
      const session = await start();
      await addMinion(session, p1, 'circulus', 0);

      const decline = async () => {
        await waitForCirculus(session);
        await session.cancelInteraction(p1);
      };
      await castSpell(session, decline);
      // declining does not use the effect up
      await castSpell(session, decline);
    });

    it('does nothing in the base', async () => {
      const session = await start();
      await addMinion(session, p1, 'circulus', 0, BASE);

      await castSpell(session);

      expect(session.game.interaction.getState()).toBe(INTERACTION_STATES.IDLE);
    });
  });

  describe('Faie Bloodwing', () => {
    const setUp = async () => {
      const session = await start();
      const faie = await addMinion(session, p1, 'faie-bloodwing', 0, BASE);
      const enemies = [
        await addMinion(session, p2, filler.id, 0),
        await addMinion(session, p2, filler.id, 2)
      ];
      const elsewhere = await addMinion(session, p2, filler.id, 0, RIGHT);
      return { session, faie, enemies, elsewhere };
    };

    it('stuns all enemies there', async () => {
      const { session, faie, enemies, elsewhere } = await setUp();

      await engage(session, faie, 0, 'stun');

      expect(enemies.map(isStunned)).toEqual([true, true]);
      expect(isStunned(elsewhere)).toBe(false);
      expect(enemies.map(enemy => enemy.remainingHp)).toEqual([4, 4]);
    });

    it('deals damage to all enemies there', async () => {
      const { session, faie, enemies, elsewhere } = await setUp();

      await engage(session, faie, 0, 'damage');

      expect(enemies.map(enemy => enemy.remainingHp)).toEqual([2, 2]);
      expect(enemies.map(isStunned)).toEqual([false, false]);
      expect(elsewhere.remainingHp).toBe(4);
    });
  });

  const isStealthed = (minion: MinionCard) => minion.modifiers.has(StealthModifier);

  const minionAt = (
    session: TestSession,
    playerId: TestPlayerId,
    zone: 'base' | typeof LEFT | typeof RIGHT,
    index: number
  ) => session.getBoardSpace(playerId, zone, index).card as MinionCard | null;

  const selectMinion = async (session: TestSession, target: MinionCard) => {
    await waitForState(session, INTERACTION_STATES.SELECTING_CARDS_ON_BOARD);
    await session.dispatch({
      type: 'selectCardOnBoard',
      payload: { playerId: p1, cardId: target.id }
    });
  };

  describe('Crystal Cloaker', () => {
    it('has Stealth at a battlefield only while there is no enemy in front of it', async () => {
      const session = await start();
      const cloaker = await addMinion(session, p1, 'crystal-cloaker', 0, BASE);
      const enemy = await addMinion(session, p2, filler.id, 1);
      expect(isStealthed(cloaker)).toBe(false);

      await engage(session, cloaker, 0);
      await vi.waitFor(() => expect(isStealthed(cloaker)).toBe(true));
      expect(cloaker.canBeAttacked(enemy)).toBe(false);

      const other = await addMinion(session, p2, filler.id, 0, BASE);
      await other.move(LEFT, 0);
      await vi.waitFor(() => expect(isStealthed(cloaker)).toBe(false));
      expect(cloaker.canBeAttacked(enemy)).toBe(true);
    });
  });

  describe('Wolf Raven', () => {
    it('stuns the minion it attacks, which still retaliates', async () => {
      const session = await start();
      const raven = await addMinion(session, p1, 'wolf-raven', 0);
      const enemy = await addMinion(session, p2, filler.id, 0);
      const other = await addMinion(session, p2, filler.id, 1);

      await attack(session, raven, enemy);

      expect(enemy.remainingHp).toBe(enemy.maxHp - raven.atk);
      expect(isStunned(enemy)).toBe(true);
      expect(isStunned(other)).toBe(false);
      // it retaliated
      expect(enemy.atk).toBeGreaterThan(0);
      expect(raven.remainingHp).toBe(raven.maxHp - enemy.atk);
    });

    it('does not stun a minion that attacks it', async () => {
      const session = await start();
      const raven = await addMinion(session, p1, 'wolf-raven', 0);
      const enemy = await addMinion(session, p2, filler.id, 0);

      await attack(session, enemy, raven);

      expect(isStunned(enemy)).toBe(false);
    });
  });

  describe('Cloud Caller', () => {
    const ABILITY = 'cloud-caller-ability';

    const isElligible = (session: TestSession, minion: MinionCard) =>
      (session.game.interaction.getContext() as any).ctx.isElligible(minion, []);

    const shatter = async (
      session: TestSession,
      caller: MinionCard,
      select: () => Promise<void>
    ) => {
      await giveInitiativeTo(session, p1);
      const using = session.useAbility(p1, caller.id, ABILITY);
      await select();
      await using;
      await vi.waitFor(() =>
        expect(session.game.interaction.getState()).toBe(INTERACTION_STATES.IDLE)
      );
    };

    it('destroys an ally Wall to deal 2 damage to any minion', async () => {
      const session = await start();
      const caller = await addMinion(session, p1, 'cloud-caller', 0, BASE);
      const wall = await addMinion(session, p1, 'ice-barrier', 0);
      const enemyWall = await addMinion(session, p2, 'ice-barrier', 1);
      const ally = await addMinion(session, p1, filler.id, 2);
      const inFront = await addMinion(session, p2, filler.id, 0);
      const target = await addMinion(session, p2, filler.id, 0, BASE);

      await shatter(session, caller, async () => {
        await waitForState(session, INTERACTION_STATES.SELECTING_CARDS_ON_BOARD);
        expect(
          [wall, enemyWall, ally].map(minion => isElligible(session, minion))
        ).toEqual([true, false, false]);
        await selectMinion(session, wall);

        await vi.waitFor(() => expect(isElligible(session, wall)).toBe(false));
        expect(
          [enemyWall, ally, target].map(minion => isElligible(session, minion))
        ).toEqual([true, true, true]);
        await selectMinion(session, target);
      });

      expect(wall.location).toBe(CARD_LOCATIONS.DISCARD_PILE);
      expect(target.remainingHp).toBe(2);
      // the Wall's On Destroyed effect triggers
      expect(isStunned(inFront)).toBe(true);
    });

    it('costs no mana, does not exhaust it, and can be used again with another Wall', async () => {
      const session = await start();
      const caller = await addMinion(session, p1, 'cloud-caller', 0, BASE);
      const walls = [
        await addMinion(session, p1, 'frigid-spines', 0),
        await addMinion(session, p1, 'frigid-spines', 1)
      ];
      const enemy = await addMinion(session, p2, filler.id, 0, BASE);
      expect(caller.abilityManager.getAbility(ABILITY)!.manaCost).toBe(0);

      for (const wall of walls) {
        await shatter(session, caller, async () => {
          await selectMinion(session, wall);
          await vi.waitFor(() => expect(isElligible(session, wall)).toBe(false));
          await selectMinion(session, enemy);
        });
        expect(caller.isExhausted).toBe(false);
      }

      expect(enemy.location).toBe(CARD_LOCATIONS.DISCARD_PILE);
    });

    it.each(['Wall', 'minion'])('keeps the Wall when no %s is picked', async declined => {
      const session = await start();
      const caller = await addMinion(session, p1, 'cloud-caller', 0, BASE);
      const wall = await addMinion(session, p1, 'frigid-spines', 0);
      const enemy = await addMinion(session, p2, filler.id, 0);

      await shatter(session, caller, async () => {
        if (declined === 'minion') {
          await selectMinion(session, wall);
          await vi.waitFor(() => expect(isElligible(session, wall)).toBe(false));
        }
        await waitForState(session, INTERACTION_STATES.SELECTING_CARDS_ON_BOARD);
        await session.cancelInteraction(p1);
      });

      expect(wall.location).toBe(LEFT);
      expect(enemy.remainingHp).toBe(4);
      expect(caller.canUseAbility(ABILITY)).toBe(true);
    });

    it('cannot be used without an ally Wall', async () => {
      const session = await start();
      const caller = await addMinion(session, p1, 'cloud-caller', 0, BASE);
      await addMinion(session, p2, 'ice-barrier', 0);
      await giveInitiativeTo(session, p1);
      expect(caller.canUseAbility(ABILITY)).toBe(false);

      await addMinion(session, p1, 'ice-barrier', 1);
      expect(caller.canUseAbility(ABILITY)).toBe(true);
    });

    it('is worth using for the AI with a Wall to destroy and an enemy to kill', async () => {
      const session = await start();
      const caller = await addMinion(session, p1, 'cloud-caller', 0, BASE);
      const enemy = await addMinion(session, p2, filler.id, 0);
      await enemy.takeDamage(caller, new AbilityDamage(2));
      await addMinion(session, p1, 'ice-barrier', 1);

      const { shouldUse } = caller.abilityManager.getAbility(ABILITY)!.blueprint.aiHints;
      expect(shouldUse(session.game, caller)).toBeGreaterThan(0);
    });
  });

  describe('Frosthorn Rhyno', () => {
    const hasDoubleAttack = (minion: MinionCard) =>
      minion.modifiers.has(DoubleAttackModifier);

    it('has Double Attack at a battlefield while it has no allies there', async () => {
      const session = await start();
      const rhyno = await addMinion(session, p1, 'frosthorn-rhyno', 0, BASE);
      const ally = await addMinion(session, p1, filler.id, 1, BASE);
      await addMinion(session, p1, filler.id, 0, RIGHT);
      await giveInitiativeTo(session, p2);
      expect(hasDoubleAttack(rhyno)).toBe(false);

      await rhyno.move(LEFT, 0);
      await vi.waitFor(() => expect(hasDoubleAttack(rhyno)).toBe(true));

      await ally.move(LEFT, 1);
      await vi.waitFor(() => expect(hasDoubleAttack(rhyno)).toBe(false));

      await ally.addToHand();
      await vi.waitFor(() => expect(hasDoubleAttack(rhyno)).toBe(true));
    });

    it('attacks twice alone, once with an ally', async () => {
      const session = await start();
      const alone = await addMinion(session, p1, 'frosthorn-rhyno', 0);
      const accompanied = await addMinion(session, p1, 'frosthorn-rhyno', 0, RIGHT);
      await addMinion(session, p1, filler.id, 1, RIGHT);
      const target = await addMinion(session, p2, 'ancient-grove', 0);
      const other = await addMinion(session, p2, 'ancient-grove', 0, RIGHT);

      await attack(session, accompanied, other);
      expect(accompanied.isExhausted).toBe(true);

      await attack(session, alone, target);
      expect(alone.isExhausted).toBe(false);
      await attack(session, alone, target);
      expect(target.isAlive).toBe(false);
      expect(alone.isExhausted).toBe(true);
    });

    it('cannot score nor attack a third time thanks to an ally joining then leaving', async () => {
      const session = await start();
      const rhyno = await addMinion(session, p1, 'frosthorn-rhyno', 0);
      const ally = await addMinion(session, p1, filler.id, 1, BASE);
      const target = await addMinion(session, p2, filler.id, 0);
      const second = await addMinion(session, p2, 'ancient-grove', 1);
      await attack(session, rhyno, target);
      expect(rhyno.isExhausted).toBe(false);

      await ally.move(LEFT, 1);
      await giveInitiativeTo(session, p1);
      expect(rhyno.canScore).toBe(false);

      await ally.move(BASE, 1);
      await attack(session, rhyno, second);
      expect(rhyno.isExhausted).toBe(true);

      await ally.move(LEFT, 1);
      await passToNextTurn(session);
      await vi.waitFor(() => expect(hasDoubleAttack(rhyno)).toBe(false));
    });
  });

  describe('Frostiva', () => {
    const stun = (session: TestSession, minion: MinionCard) =>
      minion.modifiers.add(new StunnedModifier(session.game, minion));

    it('destroys a stunned enemy it attacks before battle', async () => {
      const session = await start();
      const frostiva = await addMinion(session, p1, 'frostiva', 0);
      const enemy = await addMinion(session, p2, 'ancient-grove', 0);
      await stun(session, enemy);

      await attack(session, frostiva, enemy);

      expect(enemy.location).toBe(CARD_LOCATIONS.DISCARD_PILE);
      expect(frostiva.remainingHp).toBe(frostiva.maxHp);
      expect(frostiva.isExhausted).toBe(true);
      expect(session.game.combatSystem.isCombatOngoing).toBe(false);
    });

    it('fights other enemies normally', async () => {
      const session = await start();
      const frostiva = await addMinion(session, p1, 'frostiva', 0);
      const enemy = await addMinion(session, p2, 'ancient-grove', 0);
      await stun(session, await addMinion(session, p2, filler.id, 1));

      await attack(session, frostiva, enemy);

      expect(enemy.location).toBe(LEFT);
      expect(enemy.remainingHp).toBe(enemy.maxHp - frostiva.atk);
      expect(session.getPlayer(p2).minions).toHaveLength(2);
    });

    it('does nothing when it retaliates', async () => {
      const session = await start();
      const frostiva = await addMinion(session, p1, 'frostiva', 0);
      const enemy = await addMinion(session, p2, 'ancient-grove', 0);

      await attack(session, enemy, frostiva);

      expect(enemy.location).toBe(LEFT);
    });

    it('is known by the AI to destroy a stunned enemy', async () => {
      const session = await start();
      const frostiva = await addMinion(session, p1, 'frostiva', 0);
      const enemy = await addMinion(session, p2, 'ancient-grove', 0);
      await stun(session, enemy);
      const { shouldAttack } = frostiva.blueprint.aiHints;

      expect(shouldAttack(session.game, frostiva, enemy)).toBeGreaterThan(
        defaultAIMinion.shouldAttack(session.game, frostiva, enemy)
      );
    });
  });

  describe('Bur', () => {
    const handSize = (session: TestSession) =>
      session.getPlayer(p1).cardManager.hand.length;

    it('can be played at a battlefield, then retreat the same turn to draw a card', async () => {
      const session = await start();
      const bur = await session.addCardToHand<MinionCard>(p1, 'bur');
      expect(bur.canBePlayedAt(LEFT)).toBe(true);

      await bur.playImmediatelyAt(session.getBoardSpace(p1, LEFT, 0), {
        shouldExhaust: false
      });
      await giveInitiativeTo(session, p1);
      const before = handSize(session);
      await session.move(p1, bur.id, BASE, 0);

      await vi.waitFor(() => expect(handSize(session)).toBe(before + 1));
      expect(bur.location).toBe(BASE);
    });

    it('draws when an effect makes it retreat, but not when it engages', async () => {
      const session = await start();
      const bur = await addMinion(session, p1, 'bur', 0, BASE);
      const ally = await addMinion(session, p1, filler.id, 1, BASE);
      const before = handSize(session);

      await bur.move(LEFT, 0);
      expect(handSize(session)).toBe(before);

      await bur.player.boardSide.swapMinionPositions(bur, ally);
      await vi.waitFor(() => expect(handSize(session)).toBe(before + 1));
    });
  });

  describe('Voice of the Wind', () => {
    // any event gives the aura
    const waitForAura = async (ally: MinionCard) => {
      await ally.exhaust();
      await ally.wakeUp();
      await vi.waitFor(() => expect(ally.modifiers.has(OnMoveModifier)).toBe(true));
    };

    it('makes every non-token ally that retreats leave a ready Winter Maerid behind', async () => {
      const session = await start();
      const voice = await addMinion(session, p1, 'voice-of-the-wind', 0, BASE);
      const first = await addMinion(session, p1, filler.id, 0);
      const second = await addMinion(session, p1, filler.id, 2);
      await waitForAura(second);
      expect(voice.modifiers.has(OnMoveModifier)).toBe(false);

      await giveInitiativeTo(session, p1);
      await session.move(p1, first.id, BASE, 1);
      // moved by an effect
      await second.move(BASE, 2);

      for (const index of [0, 2]) {
        const maerid = minionAt(session, p1, LEFT, index);
        expect(maerid?.blueprintId).toBe('winter-maerid');
        expect(maerid?.isExhausted).toBe(false);
      }
    });

    it('ignores enemies, allies that engage and allies swapping positions', async () => {
      const session = await start();
      const voice = await addMinion(session, p1, 'voice-of-the-wind', 0, BASE);
      const ally = await addMinion(session, p1, filler.id, 1, BASE);
      const other = await addMinion(session, p1, filler.id, 2, BASE);
      const enemy = await addMinion(session, p2, filler.id, 0);
      await waitForAura(ally);

      await ally.move(LEFT, 1);
      await voice.player.boardSide.swapMinionPositions(ally, other);
      await enemy.move(BASE, 0);

      expect(session.getPlayer(p1).minions).toHaveLength(3);
      expect(session.getPlayer(p2).minions).toHaveLength(1);
    });

    it('does nothing for tokens', async () => {
      const session = await start();
      await addMinion(session, p1, 'voice-of-the-wind', 0, BASE);
      const ally = await addMinion(session, p1, filler.id, 0);
      const token = await addMinion(session, p1, 'winter-maerid', 1);
      await waitForAura(ally);
      expect(token.modifiers.has(OnMoveModifier)).toBe(false);

      await token.move(BASE, 1);

      expect(token.position?.isInBase).toBe(true);
      expect(minionAt(session, p1, LEFT, 1)).toBe(null);
    });

    it('does nothing once it left the base', async () => {
      const session = await start();
      const voice = await addMinion(session, p1, 'voice-of-the-wind', 0, BASE);
      const ally = await addMinion(session, p1, filler.id, 1);
      await waitForAura(ally);

      await voice.move(LEFT, 0);
      await vi.waitFor(() => expect(ally.modifiers.has(OnMoveModifier)).toBe(false));
      await ally.move(BASE, 1);

      expect(session.getPlayer(p1).minions).toHaveLength(2);
    });
  });

  describe('Ancient Grove', () => {
    it('roots only the enemies at its battlefield, until it leaves', async () => {
      const session = await start();
      const grove = await addMinion(session, p1, 'ancient-grove', 0);
      const ally = await addMinion(session, p1, filler.id, 1);
      const here = await addMinion(session, p2, filler.id, 2);
      const arriving = await addMinion(session, p2, filler.id, 0, BASE);
      const elsewhere = await addMinion(session, p2, filler.id, 0, RIGHT);
      await giveInitiativeTo(session, p2);

      await arriving.move(LEFT, 0);
      await vi.waitFor(() =>
        expect([here, arriving, elsewhere, ally].map(minion => minion.canMove)).toEqual([
          false,
          false,
          true,
          true
        ])
      );

      await grove.addToHand();
      await vi.waitFor(() => expect(here.canMove && arriving.canMove).toBe(true));
    });

    it('takes 1 influence from the enemies at its battlefield, down to 0', async () => {
      const session = await start();
      const grove = await addMinion(session, p1, 'ancient-grove', 0, BASE);
      const ally = await addMinion(session, p1, 'frostiva', 1);
      const enemies = [
        await addMinion(session, p2, 'frostiva', 0),
        await addMinion(session, p2, 'ice-barrier', 1),
        await addMinion(session, p2, 'frostiva', 0, RIGHT),
        await addMinion(session, p2, 'frostiva', 0, BASE)
      ];
      const getStats = () => [ally, ...enemies].map(minion => minion.commandment);
      const player = session.getPlayer(p2);
      const evaluateArrival = () =>
        getCommandmentAt(session.game, player, enemies[3], LEFT);
      expect(getStats()).toEqual([2, 2, 0, 2, 2]);
      expect(evaluateArrival()).toBe(2);

      await grove.move(LEFT, 0);
      await vi.waitFor(() => expect(getStats()).toEqual([2, 1, 0, 2, 2]));
      expect(evaluateArrival()).toBe(1);

      await enemies[3].move(LEFT, 2);
      await vi.waitFor(() => expect(getStats()).toEqual([2, 1, 0, 2, 1]));
      expect(evaluateArrival()).toBe(1);

      await grove.addToHand();
      await vi.waitFor(() => expect(getStats()).toEqual([2, 2, 0, 2, 2]));
    });

    it('can be played at a battlefield, and has to be attacked first', async () => {
      const session = await start();
      const grove = await session.addCardToHand<MinionCard>(p1, 'ancient-grove');
      const ally = await addMinion(session, p1, filler.id, 1);
      const enemy = await addMinion(session, p2, filler.id, 0);
      expect(grove.canBePlayedAt(LEFT)).toBe(true);

      await grove.playImmediatelyAt(session.getBoardSpace(p1, LEFT, 0), {});
      await giveInitiativeTo(session, p2);

      expect(grove.canBeAttacked(enemy)).toBe(true);
      expect(ally.canBeAttacked(enemy)).toBe(false);
    });
  });

  describe('Draugar Lord', () => {
    it.each([
      [
        'its tomb is broken',
        async (session: TestSession, tomb: MinionCard) =>
          tomb.takeDamage(tomb, new AbilityDamage(2))
      ],
      ['the next turn starts', (session: TestSession) => passToNextTurn(session)]
    ])('rises once from an Ice Barrier when %s', async (_when, breakTomb) => {
      const session = await start();
      const lord = await addMinion(session, p1, 'draugar-lord', 1);
      const enemy = await addMinion(session, p2, filler.id, 1);

      await lord.takeDamage(enemy, new AbilityDamage(lord.maxHp));
      const tomb = minionAt(session, p1, LEFT, 1)!;
      expect(tomb.blueprintId).toBe('ice-barrier');

      await breakTomb(session, tomb);
      const risen = minionAt(session, p1, LEFT, 1)!;
      expect(risen.blueprintId).toBe('draugar-lord');
      expect(risen.remainingHp).toBe(lord.blueprint.maxHp);
      expect(risen.isExhausted).toBe(false);
      expect((risen.serialize() as any).description).toBe('');
      expect(isStunned(enemy)).toBe(true);

      await risen.takeDamage(enemy, new AbilityDamage(risen.maxHp));
      expect(minionAt(session, p1, LEFT, 1)).toBe(null);
    });
  });

  describe('Ghost Seraphim', () => {
    it('is the only minion able to score at its battlefield', async () => {
      const session = await start();
      const seraphim = await addMinion(session, p1, 'ghost-seraphim', 0, BASE);
      const ally = await addMinion(session, p1, filler.id, 1);
      const enemy = await addMinion(session, p2, filler.id, 0);
      const arriving = await addMinion(session, p2, filler.id, 1, BASE);
      const elsewhere = await addMinion(session, p2, filler.id, 0, RIGHT);
      const canScore = () =>
        [seraphim, ally, enemy, arriving, elsewhere].map(minion => minion.canScore);
      await vi.waitFor(() =>
        expect(canScore()).toEqual([false, true, true, false, true])
      );

      await giveInitiativeTo(session, p1);
      await session.move(p1, seraphim.id, LEFT, 0);
      await arriving.move(LEFT, 1);
      await vi.waitFor(() =>
        expect(canScore()).toEqual([true, false, false, false, true])
      );

      // Flanking: straight to the other battlefield
      expect(
        seraphim.potentialMoveTargets.some(space => space.position.zone === RIGHT)
      ).toBe(true);
      await seraphim.move(RIGHT, 0);
      await vi.waitFor(() => expect(canScore()).toEqual([true, true, true, true, false]));

      await seraphim.addToHand();
      await vi.waitFor(() => expect(elsewhere.canScore).toBe(true));
    });

    it('stops another one, and its effect stays until both left', async () => {
      const session = await start();
      const mine = await addMinion(session, p1, 'ghost-seraphim', 0);
      const theirs = await addMinion(session, p2, 'ghost-seraphim', 0);
      const enemy = await addMinion(session, p2, filler.id, 1);
      const canScore = () => [mine, theirs, enemy].map(minion => minion.canScore);
      // any event gives the aura
      await giveInitiativeTo(session, p2);
      await vi.waitFor(() => expect(canScore()).toEqual([false, false, false]));

      await mine.addToHand();
      await vi.waitFor(() => expect(canScore()).toEqual([false, true, false]));

      await theirs.addToHand();
      await vi.waitFor(() => expect(canScore()).toEqual([false, false, true]));
    });
  });

  describe('Huldra', () => {
    const stun = (session: TestSession, minion: MinionCard) =>
      minion.modifiers.add(new StunnedModifier(session.game, minion));

    const getInfluence = (session: TestSession, playerId: TestPlayerId) => {
      const { leftBattlefield, rightBattlefield } = session.getPlayer(playerId).boardSide;
      return [leftBattlefield.commandmentScore, rightBattlefield.commandmentScore];
    };

    it('gains 1 influence for each enemy stunned at its battlefield', async () => {
      const session = await start();
      const huldra = await addMinion(session, p1, 'huldra', 0, BASE);
      const first = await addMinion(session, p2, filler.id, 0);
      const second = await addMinion(session, p2, filler.id, 1);
      const elsewhere = await addMinion(session, p2, filler.id, 0, RIGHT);
      const ally = await addMinion(session, p1, filler.id, 1);

      await stun(session, first);
      expect(getInfluence(session, p1)).toEqual([0, 0]);

      await huldra.move(LEFT, 0);
      // already stunned
      await stun(session, first);
      await stun(session, ally);
      await stun(session, elsewhere);
      expect(getInfluence(session, p1)).toEqual([0, 0]);

      await stun(session, second);
      expect(getInfluence(session, p1)).toEqual([1, 0]);

      // freed, then stunned again
      await first.modifiers.remove(StunnedModifier);
      await stun(session, first);
      expect(getInfluence(session, p1)).toEqual([2, 0]);
      expect(getInfluence(session, p2)).toEqual([0, 0]);
    });

    it('gains influence for the new turn when an Ice Barrier breaks as it starts', async () => {
      const session = await start();
      await addMinion(session, p1, 'huldra', 1);
      await addMinion(session, p1, 'ice-barrier', 0);
      const enemy = await addMinion(session, p2, filler.id, 0);

      await passToNextTurn(session);

      expect(isStunned(enemy)).toBe(true);
      expect(getInfluence(session, p1)).toEqual([1, 0]);

      // the stun is for the start of the turn after
      await enemy.exhaust();
      await passToNextTurn(session);
      expect(enemy.isExhausted).toBe(true);
    });

    it('makes stunning an enemy there worth more for the AI of its player, and less for the other', async () => {
      const session = await start();
      const huldra = await addMinion(session, p1, 'huldra', 0, BASE);
      const enemy = await addMinion(session, p2, filler.id, 0);
      const evaluate = () =>
        [p1, p2].map(id => evaluateStun(session.game, session.getPlayer(id), enemy));
      const [before, opponentBefore] = evaluate();

      await huldra.move(LEFT, 0);

      const [after, opponentAfter] = evaluate();
      expect(after).toBeGreaterThan(before);
      expect(opponentAfter).toBeLessThan(opponentBefore);
    });
  });

  // every hint has to give a number on a board where the effects have something to do
  it.each([
    'circulus',
    'fenrir-warmaster',
    'freeblade',
    'faie-bloodwing',
    'hearth-sister',
    'sleet-dasher',
    'snow-chaser',
    'ice-elemental',
    'ghost-wolf',
    'crystal-cloaker',
    'wolf-raven',
    'cloud-caller',
    'frosthorn-rhyno',
    'frostiva',
    'voice-of-the-wind',
    'winter-maerid',
    'ancient-grove',
    'draugar-lord',
    'ghost-seraphim',
    'huldra'
  ])('%s has valid AI scores', async id => {
    const session = await start();
    await addMinion(session, p1, id, 0);
    await addMinion(session, p1, id, 0, BASE);
    await addMinion(session, p2, id, 0, BASE);
    await addMinion(session, p2, filler.id, 1);
    const stunned = await addMinion(session, p2, filler.id, 0);
    await stunned.modifiers.add(new StunnedModifier(session.game, stunned));
    await session.addCardToHand(p1, id);
    await giveInitiativeTo(session, p1);
    const warn = vi.spyOn(session.game.logger, 'warn');

    const moves = new AIMoveEvaluator(session.game, p1).getPossibleMoves();

    expect(moves.length).toBeGreaterThan(1);
    expect(moves.every(move => Number.isFinite(move.score))).toBe(true);
    expect(warn).not.toHaveBeenCalled();
  });
});
