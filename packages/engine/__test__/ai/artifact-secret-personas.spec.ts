import { afterEach, describe, expect, it, vi } from 'vitest';
import { AISystem } from '../../src/ai/ai.system';
import { equipTargeting } from '../../src/ai/artifact-personas';
import { evaluateStatBuff } from '../../src/ai/evaluation';
import { CARD_LOCATIONS } from '../../src/card/card.enums';
import type { ArtifactCard } from '../../src/card/entities/artifact.entity';
import type { MinionCard } from '../../src/card/entities/minion.entity';
import type { SecretCard } from '../../src/card/entities/secret.entity';
import { GAME_PHASES, INTERACTION_STATES } from '../../src/game/game.enums';
import { EquippedModifier } from '../../src/modifier/modifiers/equip.modifier';
import { deckOf, makeTestMinion } from '../helpers/test-cards';
import { TEST_PLAYER_IDS, TestSession, type TestPlayerId } from '../helpers/test-session';

const p1 = TEST_PLAYER_IDS.player1;
const p2 = TEST_PLAYER_IDS.player2;
const LEFT = CARD_LOCATIONS.LEFT_BATTLEFIELD;
const RIGHT = CARD_LOCATIONS.RIGHT_BATTLEFIELD;

// 1 atk, 4 hp, 0 commandment
const sturdy = makeTestMinion({ id: 'test-sturdy', manaSupply: 2, maxHp: 4 });

const isMainPhase = (snapshot: any) =>
  snapshot.kind === 'state' && snapshot.state.phase.state === GAME_PHASES.MAIN;

describe('Artifact and secret personas', () => {
  const sessions: TestSession[] = [];

  afterEach(() => {
    for (const session of sessions.splice(0)) session.shutdown();
  });

  const start = async () => {
    const session = await TestSession.builder()
      .withBlueprints(sturdy)
      .withConfig({ SHOULD_PAY_MANA: false })
      .withPlayer1Deck(deckOf(sturdy.id, 10))
      .withPlayer2Deck(deckOf(sturdy.id, 10))
      .build();
    sessions.push(session);
    await session.waitForSnapshot(isMainPhase);
    return session;
  };

  const addMinion = (
    session: TestSession,
    playerId: TestPlayerId,
    zone: 'base' | typeof LEFT | typeof RIGHT,
    index: number
  ) => session.addMinionToBoard(playerId, sturdy.id, zone, index) as Promise<MinionCard>;

  describe('evaluateStatBuff', () => {
    it('is worth the stats gained on an ally, and lost on an enemy', async () => {
      const session = await start();
      const ally = await addMinion(session, p1, LEFT, 0);
      const enemy = await addMinion(session, p2, LEFT, 0);
      const buff = evaluateStatBuff(session.game, session.player1, ally, { atk: 2 });

      expect(buff).toBeGreaterThan(0);
      expect(evaluateStatBuff(session.game, session.player1, enemy, { atk: -2 })).toBe(
        buff
      );
      expect(
        evaluateStatBuff(
          session.game,
          session.player1,
          ally,
          { atk: 2 },
          { thisTurnOnly: true }
        )
      ).toBeLessThan(buff);
    });
  });

  describe('artifacts', () => {
    const addArtifact = (session: TestSession, blueprintId: string) =>
      session.addCardToHand<ArtifactCard>(p1, blueprintId);

    const shouldPlay = (session: TestSession, artifact: ArtifactCard) =>
      artifact.blueprint.aiHints.shouldPlay(session.game, artifact);

    it('equipment is only worth playing with an ally to equip', async () => {
      const session = await start();
      const staff = await addArtifact(session, 'staff-of-ykir');

      expect(shouldPlay(session, staff)).toBe(0);

      await addMinion(session, p1, LEFT, 0);
      expect(shouldPlay(session, staff)).toBeGreaterThan(0);
    });

    it('moving equipment to another ally is only worth the difference', async () => {
      const session = await start();
      const onBattlefield = await addMinion(session, p1, LEFT, 0);
      const inBase = await addMinion(session, p1, 'base', 0);
      const staff = await addArtifact(session, 'staff-of-ykir');
      const evaluateEquip = (_game: unknown, _card: unknown, target: MinionCard) =>
        evaluateStatBuff(session.game, session.player1, target, { atk: 2 });
      const equip = equipTargeting(evaluateEquip);
      // pretends the staff is equipped to the minion on the battlefield
      const equipped = {
        ...staff,
        modifiers: {
          list: [
            new EquippedModifier(session.game, staff, {
              attachedTo: onBattlefield,
              modifiersToAdd: []
            })
          ]
        }
      } as unknown as ArtifactCard;

      expect(equip.evaluate(session.game, equipped, onBattlefield)).toBe(0);
      expect(equip.evaluate(session.game, equipped, inBase)).toBe(
        evaluateEquip(null, null, inBase) - evaluateEquip(null, null, onBattlefield)
      );
    });

    it('Ember Censer is worth its burn on the enemies', async () => {
      const session = await start();
      const censer = await addArtifact(session, 'ember-censer');

      expect(shouldPlay(session, censer)).toBe(0);

      await addMinion(session, p2, LEFT, 0);
      expect(shouldPlay(session, censer)).toBeGreaterThan(0);
    });

    it('Dynasty Standard is worth using where allies are', async () => {
      const session = await start();
      const standard = await addArtifact(session, 'dynasty-standard');
      const shouldUse = () =>
        standard.blueprint.abilities[0].aiHints.shouldUse(session.game, standard);

      expect(shouldUse()).toBe(0);

      await addMinion(session, p1, LEFT, 0);
      expect(shouldUse()).toBeGreaterThan(0);
    });
  });

  describe('secrets', () => {
    it('Lost in the Desert is worth placing where an enemy is alone', async () => {
      const session = await start();
      await addMinion(session, p2, LEFT, 0);
      await addMinion(session, p2, RIGHT, 0);
      await addMinion(session, p2, RIGHT, 1);
      const secret = await session.addCardToHand<SecretCard>(p1, 'lost-in-the-desert');
      const shouldPlaceAt = (zone: typeof LEFT | typeof RIGHT) =>
        secret.blueprint.aiHints.shouldPlaceAt(session.game, secret, zone);

      expect(shouldPlaceAt(LEFT)).toBeGreaterThan(0);
      expect(shouldPlaceAt(RIGHT)).toBe(0);
      expect(secret.blueprint.aiHints.shouldPlay(session.game, secret)).toBeGreaterThan(
        0
      );
    });

    it('is not worth playing with nothing to catch', async () => {
      const session = await start();
      const secret = await session.addCardToHand<SecretCard>(p1, 'lost-in-the-desert');

      expect(secret.blueprint.aiHints.shouldPlay(session.game, secret)).toBe(0);
    });

    it('the AI sets it at the battlefield where it is worth the most', async () => {
      const session = await start();
      await addMinion(session, p2, RIGHT, 0);
      await addMinion(session, p2, LEFT, 0);
      await addMinion(session, p2, LEFT, 1);
      const secret = await session.addCardToHand<SecretCard>(p1, 'lost-in-the-desert');

      const playing = session.declarePlay(p1, secret.id);
      await vi.waitFor(() =>
        expect(session.game.interaction.getState()).toBe(
          INTERACTION_STATES.SELECTING_CARDS_ON_BOARD
        )
      );
      await new AISystem(session.game, p1, () => {}).playBestMove();
      await playing;

      expect(session.player1.boardSide.rightBattlefield.secretCard?.equals(secret)).toBe(
        true
      );
    });
  });
});
