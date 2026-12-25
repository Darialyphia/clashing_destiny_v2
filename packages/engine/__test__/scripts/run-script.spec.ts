import { afterEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { CARD_LOCATIONS } from '../../src/card/card.enums';
import { Game } from '../../src/game/game';
import type { MinionCard } from '../../src/card/entities/minion.entity';
import { BattlefieldEffectModifier } from '../../src/modifier/modifiers/battlefield-effect.modifier';
import {
  defineScript,
  withoutScriptedInputs,
  type GameScriptRegistry
} from '../../src/game/scripts/game-script';
import { GAME_PHASES } from '../../src/game/game.enums';
import { defaultConfig } from '../../src/config';
import {
  InvalidScriptArgsError,
  ScriptedInputsDisabledError,
  UnknownScriptError
} from '../../src/input/input-errors';
import { TEST_PLAYER_IDS, TestSession, type TestPlayerId } from '../helpers/test-session';
import {
  deckOf,
  makeTestArtifact,
  makeTestMinion,
  makeTestSecret
} from '../helpers/test-cards';

const minion = makeTestMinion({ id: 'test-script-minion', manaSupply: 1, maxHp: 3 });
const secret = makeTestSecret('test-script-secret');
const artifact = makeTestArtifact('test-script-artifact');
const p1 = TEST_PLAYER_IDS.player1;

const collectErrors = (game: Game) => {
  const errors: Error[] = [];
  game.on('game.error', event => {
    errors.push(event.data.error);
  });
  return errors;
};

const newestCard = (session: TestSession) => session.game.cardSystem.cards.at(-1)!;

const isMainPhase = (snapshot: any) =>
  snapshot.kind === 'state' && snapshot.state.phase.state === GAME_PHASES.MAIN;

describe('runScript input', () => {
  const sessions: TestSession[] = [];

  afterEach(() => {
    for (const session of sessions.splice(0)) session.shutdown();
  });

  const start = async (
    configure = (builder: ReturnType<typeof TestSession.builder>) => builder
  ) => {
    const session = await configure(
      TestSession.builder()
        .withBlueprints(minion, secret, artifact)
        .withPlayer1Deck(deckOf(minion.id, 20))
        .withPlayer2Deck(deckOf(minion.id, 20))
        .withConfig({ ALLOW_SCRIPTED_INPUTS: true })
    ).build();
    sessions.push(session);
    await session.waitForSnapshot(isMainPhase);
    return session;
  };

  it('runs a built-in script that adds a card to a hand', async () => {
    const session = await start();
    const handSize = session.getCardsInHand(p1).length;

    await session.runScript('addCardToHand', { playerId: p1, blueprintId: minion.id });

    const hand = session.getCardsInHand(p1);
    expect(hand).toHaveLength(handSize + 1);
    expect(hand.at(-1)!.blueprintId).toBe(minion.id);
    expect(hand.at(-1)!.location).toBe(CARD_LOCATIONS.HAND);
  });

  it('is rejected when ALLOW_SCRIPTED_INPUTS is off, which is the default', async () => {
    const session = await start(builder =>
      builder.withConfig({ ALLOW_SCRIPTED_INPUTS: defaultConfig.ALLOW_SCRIPTED_INPUTS })
    );
    const errors = collectErrors(session.game);
    const handSize = session.getCardsInHand(p1).length;

    await session.runScript('addCardToHand', { playerId: p1, blueprintId: minion.id });

    expect(defaultConfig.ALLOW_SCRIPTED_INPUTS).toBe(false);
    expect(errors).toEqual([expect.any(ScriptedInputsDisabledError)]);
    expect(session.getCardsInHand(p1)).toHaveLength(handSize);
  });

  it('replays scripts and normal inputs from the serialized history to the same state', async () => {
    const scripts: GameScriptRegistry = {
      reserveCopies: defineScript(
        z.object({ playerId: z.string(), blueprintId: z.string(), count: z.number() }),
        async (game, args) => {
          const player = game.playerSystem.getPlayerById(args.playerId)!;
          for (let i = 0; i < args.count; i++) {
            const card = await player.generateCard(args.blueprintId, false);
            await card.addToReserve();
          }
        }
      )
    };
    const session = await start(builder => builder.withScripts(scripts));
    const mover = session.game.turnSystem.initiativePlayer.id as TestPlayerId;
    const cardIdsBefore = new Set(session.game.cardSystem.cards.map(card => card.id));

    await session.runScript('addCardToHand', { playerId: p1, blueprintId: minion.id });
    await session.runScript('summonMinion', {
      playerId: mover,
      blueprintId: minion.id,
      spaceId: session.getBoardSpace(mover, CARD_LOCATIONS.BASE, 0).id,
      exhausted: false
    });
    await session.runScript('reserveCopies', {
      playerId: p1,
      blueprintId: minion.id,
      count: 2
    });
    const scriptedCardIds = session.game.cardSystem.cards
      .map(card => card.id)
      .filter(id => !cardIdsBefore.has(id));
    const summoned = session.getBoardSpace(mover, CARD_LOCATIONS.BASE, 0).card!;
    // a normal input that refers to a card created by a script
    await session.move(mover, summoned.id, CARD_LOCATIONS.LEFT_BATTLEFIELD, 0);
    expect(summoned.location).toBe(CARD_LOCATIONS.LEFT_BATTLEFIELD);

    const { initialState, history } = session.game.serialize();
    const replay = new Game({
      ...initialState,
      overrides: session.game.options.overrides,
      scripts,
      history
    });
    await replay.initialize();
    await vi.waitFor(() => {
      expect(replay.inputSystem.serialize()).toEqual(history);
    });
    await replay.snapshotSystem.takeSnapshot();

    const replayedCardIds = scriptedCardIds.filter(id =>
      replay.cardSystem.getCardById(id)
    );
    expect(scriptedCardIds).toHaveLength(4);
    expect(replayedCardIds).toEqual(scriptedCardIds);
    await session.game.snapshotSystem.takeSnapshot();
    const original = session.game.snapshotSystem.getLatestOmniscientSnapshot();
    const replayed = replay.snapshotSystem.getLatestOmniscientSnapshot();
    expect(replayed.kind).toBe('state');
    expect(replayed.kind === 'state' && replayed.state).toEqual(
      original.kind === 'state' && original.state
    );
    replay.shutdown();
  });

  it('adds a card to the top or bottom of a deck, or to the Reserve', async () => {
    const session = await start();
    const deck = session.player1.cardManager.mainDeck;
    const deckSize = deck.cards.length;

    await session.runScript('addCardToDeck', {
      playerId: p1,
      blueprintId: minion.id,
      position: 'top'
    });
    const top = newestCard(session);
    await session.runScript('addCardToDeck', {
      playerId: p1,
      blueprintId: minion.id,
      position: 'bottom'
    });
    const bottom = newestCard(session);
    await session.runScript('addCardToReserve', { playerId: p1, blueprintId: minion.id });
    const reserved = newestCard(session);

    expect(deck.cards).toHaveLength(deckSize + 2);
    expect(deck.cards[0].id).toBe(top.id);
    expect(deck.cards.at(-1)!.id).toBe(bottom.id);
    expect(reserved.location).toBe(CARD_LOCATIONS.RESERVE);
    expect(new Set([top.id, bottom.id, reserved.id]).size).toBe(3);
  });

  it('adds a card to a discard pile and draws cards', async () => {
    const session = await start();
    const { cardManager } = session.player1;
    const handSize = cardManager.hand.length;
    const [first, second] = cardManager.mainDeck.cards;

    await session.runScript('addCardToDiscardPile', {
      playerId: p1,
      blueprintId: minion.id
    });
    const discarded = newestCard(session);
    await session.runScript('drawCards', { playerId: p1, amount: 2 });

    expect(discarded.location).toBe(CARD_LOCATIONS.DISCARD_PILE);
    expect(cardManager.hand.map(card => card.id)).toEqual(
      expect.arrayContaining([first.id, second.id])
    );
    expect(cardManager.hand).toHaveLength(handSize + 2);
  });

  it("refills a player's mana to what they had at the start of the turn", async () => {
    const session = await start();
    // 5 cards in hand, 1 Supply each
    expect(session.player1.mana).toBe(5);
    // mana is a snapshot (ADR-0001): a card that joins the hand doesn't raise the refill
    await session.runScript('addCardToHand', { playerId: p1, blueprintId: minion.id });
    await session.runScript('setMana', { playerId: p1, amount: 0 });

    await session.runScript('refillMana', { playerId: p1 });

    expect(session.player1.mana).toBe(5);
  });

  it('places a Secret at a battlefield and equips an Artifact', async () => {
    const session = await start();

    await session.runScript('placeSecret', {
      playerId: p1,
      blueprintId: secret.id,
      zone: CARD_LOCATIONS.RIGHT_BATTLEFIELD
    });
    const placedSecret = newestCard(session);
    const space = session.getBoardSpace(p1, CARD_LOCATIONS.BASE, 1);
    await session.runScript('equipArtifact', {
      playerId: p1,
      blueprintId: artifact.id,
      spaceId: space.id
    });

    expect(session.player1.boardSide.rightBattlefield.secretCard?.id).toBe(
      placedSecret.id
    );
    expect(placedSecret.location).toBe(CARD_LOCATIONS.RIGHT_BATTLEFIELD);
    expect(space.card?.blueprintId).toBe(artifact.id);
  });

  it('deals damage to a minion, exhausts it and readies it', async () => {
    const session = await start();
    await session.runScript('summonMinion', {
      playerId: p1,
      blueprintId: minion.id,
      spaceId: session.getBoardSpace(p1, CARD_LOCATIONS.BASE, 0).id,
      exhausted: false
    });
    const summoned = newestCard(session) as MinionCard;

    await session.runScript('dealDamage', { cardId: summoned.id, amount: 2 });
    expect(summoned.remainingHp).toBe(1);

    await session.runScript('exhaustCard', { cardId: summoned.id });
    expect(summoned.isExhausted).toBe(true);

    await session.runScript('readyCard', { cardId: summoned.id });
    expect(summoned.isExhausted).toBe(false);

    await session.runScript('dealDamage', { cardId: summoned.id, amount: 1 });
    expect(summoned.location).toBe(CARD_LOCATIONS.DISCARD_PILE);
  });

  it("sets a battlefield's influence, a player's VP and a player's mana", async () => {
    const session = await start();

    await session.runScript('setInfluence', {
      playerId: p1,
      zone: CARD_LOCATIONS.LEFT_BATTLEFIELD,
      amount: 3
    });
    await session.runScript('setVictoryPoints', { playerId: p1, amount: 4 });
    await session.runScript('setMana', { playerId: p1, amount: 7 });

    expect(session.player1.boardSide.leftBattlefield.commandmentScore).toBe(3);
    expect(session.player1.boardSide.rightBattlefield.commandmentScore).toBe(0);
    expect(session.player1.victoryPoints).toBe(4);
    expect(session.player1.mana).toBe(7);

    await session.runScript('setVictoryPoints', { playerId: p1, amount: 1 });
    await session.runScript('setMana', { playerId: p1, amount: 0 });
    expect(session.player1.victoryPoints).toBe(1);
    expect(session.player1.mana).toBe(0);
  });

  it.each([CARD_LOCATIONS.LEFT_BATTLEFIELD, CARD_LOCATIONS.RIGHT_BATTLEFIELD])(
    'replaces the Location of the %s',
    async zone => {
      const session = await start();
      const { game } = session;
      const locationAt = (at: typeof zone) =>
        (at === CARD_LOCATIONS.LEFT_BATTLEFIELD
          ? session.player1.boardSide.leftBattlefield
          : session.player1.boardSide.rightBattlefield
        ).sharedLocationCard!;
      const otherZone =
        zone === CARD_LOCATIONS.LEFT_BATTLEFIELD
          ? CARD_LOCATIONS.RIGHT_BATTLEFIELD
          : CARD_LOCATIONS.LEFT_BATTLEFIELD;
      const replaced = locationAt(zone);
      const other = locationAt(otherZone);
      const owner = replaced.player;
      const effect = new BattlefieldEffectModifier('test-effect', game, replaced, {
        mixins: []
      });
      await replaced.modifiers.add(effect);
      // Rooted aura for the minions there
      await session.runScript('summonMinion', {
        playerId: p1,
        blueprintId: minion.id,
        spaceId: session.getBoardSpace(p1, zone, 0).id,
        exhausted: false
      });
      const here = newestCard(session);
      const modifiersBefore = here.modifiers.list.length;

      await session.runScript('setLocation', { zone, blueprintId: 'the-lost-ruins' });

      const location = locationAt(zone);
      expect(location.blueprintId).toBe('the-lost-ruins');
      expect(location.player.id).toBe(owner.id);
      expect(location.location).toBe(zone);
      expect(location.isRevealed).toBe(true);
      expect(here.modifiers.list.length).toBe(modifiersBefore + 1);
      expect(locationAt(otherZone)).toBe(other);
      // the effects given to the battlefield stay there
      expect(location.modifiers.has('test-effect')).toBe(true);
      expect(owner.cardManager.locationDeck.cards.at(-1)).toBe(replaced);

      // the effect of a Location that is replaced ends
      await session.runScript('setLocation', { zone, blueprintId: replaced.blueprintId });
      expect(here.modifiers.list.length).toBe(modifiersBefore);

      // the Locations still rotate on the next turn
      const turn = game.turnSystem.elapsedTurns;
      const newLeft = locationAt(CARD_LOCATIONS.LEFT_BATTLEFIELD);
      while (game.turnSystem.elapsedTurns === turn) {
        await session.pass(game.turnSystem.initiativePlayer.id as TestPlayerId);
      }
      expect(locationAt(CARD_LOCATIONS.RIGHT_BATTLEFIELD)).toBe(newLeft);
      expect(locationAt(CARD_LOCATIONS.LEFT_BATTLEFIELD)).toBeTruthy();
    }
  );

  it('rejects a Location change with a card that is not a Location', async () => {
    const session = await start();
    const errors = collectErrors(session.game);
    const { leftBattlefield } = session.player1.boardSide;
    const before = leftBattlefield.sharedLocationCard;

    await session.runScript('setLocation', {
      zone: CARD_LOCATIONS.LEFT_BATTLEFIELD,
      blueprintId: minion.id
    });

    expect(errors).toEqual([expect.any(InvalidScriptArgsError)]);
    expect(leftBattlefield.sharedLocationCard).toBe(before);
  });

  it('is rejected in a game whose options went through withoutScriptedInputs, as matchmade games do', async () => {
    const session = await start(builder => builder.withScripts({ custom: () => {} }));
    const matchmade = new Game(withoutScriptedInputs(session.game.options));
    const errors = collectErrors(matchmade);
    await matchmade.initialize();

    expect(session.game.config.ALLOW_SCRIPTED_INPUTS).toBe(true);
    expect(matchmade.config.ALLOW_SCRIPTED_INPUTS).toBe(false);
    expect(matchmade.getScript('custom')).toBeUndefined();
    await matchmade.dispatch({
      type: 'runScript',
      payload: {
        playerId: p1,
        scriptId: 'addCardToHand',
        args: { playerId: p1, blueprintId: minion.id }
      }
    });
    expect(errors).toEqual([expect.any(ScriptedInputsDisabledError)]);
    matchmade.shutdown();
  });

  it('is rejected when the script is unknown', async () => {
    const session = await start();
    const errors = collectErrors(session.game);

    await session.runScript('doesNotExist');

    expect(errors).toEqual([expect.any(UnknownScriptError)]);
  });
});
