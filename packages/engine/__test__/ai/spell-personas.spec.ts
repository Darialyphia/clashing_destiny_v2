import { afterEach, describe, expect, it, vi } from 'vitest';
import { AISystem } from '../../src/ai/ai.system';
import { mergeSpellTraits } from '../../src/ai/hint-personas';
import { spellPersona } from '../../src/ai/spell-personas';
import { CARD_LOCATIONS } from '../../src/card/card.enums';
import type { MinionCard } from '../../src/card/entities/minion.entity';
import type { SpellCard } from '../../src/card/entities/spell.entity';
import { GAME_PHASES, INTERACTION_STATES } from '../../src/game/game.enums';
import { AbilityDamage } from '../../src/utils/damage';
import { deckOf, makeTestMinion } from '../helpers/test-cards';
import { TEST_PLAYER_IDS, TestSession, type TestPlayerId } from '../helpers/test-session';

const p1 = TEST_PLAYER_IDS.player1;
const p2 = TEST_PLAYER_IDS.player2;
const LEFT = CARD_LOCATIONS.LEFT_BATTLEFIELD;

// 1 atk, 4 hp, 0 commandment
const sturdy = makeTestMinion({ id: 'test-sturdy', manaSupply: 2, maxHp: 4 });

const isMainPhase = (snapshot: any) =>
  snapshot.kind === 'state' && snapshot.state.phase.state === GAME_PHASES.MAIN;

describe('Spell personas', () => {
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
    zone: 'base' | typeof LEFT,
    index: number
  ) => session.addMinionToBoard(playerId, sturdy.id, zone, index) as Promise<MinionCard>;

  const damage = (minion: MinionCard, amount: number) =>
    minion.takeDamage(minion, new AbilityDamage(amount));

  const addSpell = (session: TestSession, blueprintId: string) =>
    session.addCardToHand<SpellCard>(p1, blueprintId);

  const shouldPlay = (session: TestSession, spell: SpellCard) =>
    spell.blueprint.aiHints.shouldPlay(session.game, spell);

  /**
   * plays the spell by hand, then hands its target selection to the AI
   */
  const playWithAiTarget = async (session: TestSession, spell: SpellCard) => {
    const playing = session.declarePlay(p1, spell.id);
    await vi.waitFor(() =>
      expect(session.game.interaction.getState()).toBe(
        INTERACTION_STATES.SELECTING_CARDS_ON_BOARD
      )
    );
    const ai = new AISystem(session.game, p1, () => {});
    await ai.playBestMove();
    await playing;
  };

  it('traits adjust a spell persona', async () => {
    const session = await start();
    const spell = await addSpell(session, 'tempest');
    const persona = spellPersona(() => 10);
    const merged = mergeSpellTraits(persona, {
      shouldPlay: (_game, _card, base) => base + 5
    });

    expect(merged.shouldPlay(session.game, spell)).toBe(
      persona.shouldPlay(session.game, spell) + 5
    );
  });

  describe('Phoenix Fire', () => {
    it('is worth playing on an enemy at a battlefield', async () => {
      const session = await start();
      await addMinion(session, p2, LEFT, 0);
      const spell = await addSpell(session, 'phoenixFire');

      expect(shouldPlay(session, spell)).toBeGreaterThan(0);
    });

    it('destroys the enemy it can destroy rather than damaging a healthy one', async () => {
      const session = await start();
      const healthy = await addMinion(session, p2, LEFT, 0);
      const wounded = await addMinion(session, p2, LEFT, 1);
      await damage(wounded, 2);
      const spell = await addSpell(session, 'phoenixFire');

      await playWithAiTarget(session, spell);

      expect(wounded.isAlive).toBe(false);
      expect(healthy.remainingHp).toBe(4);
    });
  });

  describe('Tempest', () => {
    it('is not worth playing when it only damages allies', async () => {
      const session = await start();
      await addMinion(session, p1, LEFT, 0);
      await addMinion(session, p1, LEFT, 1);
      const spell = await addSpell(session, 'tempest');

      expect(shouldPlay(session, spell)).toBeLessThan(0);
    });

    it('is worth playing when it destroys enemies', async () => {
      const session = await start();
      const first = await addMinion(session, p2, LEFT, 0);
      const second = await addMinion(session, p2, LEFT, 1);
      await damage(first, 2);
      await damage(second, 2);
      const spell = await addSpell(session, 'tempest');

      expect(shouldPlay(session, spell)).toBeGreaterThan(0);
    });
  });

  describe('Martyrdom', () => {
    it('sacrifices an ally when the influence stops the opponent from winning the battlefield', async () => {
      const session = await start();
      // 1 atk: 1 influence, enough to draw with the 1 influence the opponent could still score from hand
      await addMinion(session, p1, LEFT, 0);
      const spell = await addSpell(session, 'martyrdom');

      expect(shouldPlay(session, spell)).toBeGreaterThan(0);
    });

    it('does not sacrifice an ally when the influence changes nothing', async () => {
      const session = await start();
      await addMinion(session, p1, LEFT, 0);
      await session.player2.boardSide.leftBattlefield.gainScore(5);
      const spell = await addSpell(session, 'martyrdom');

      expect(shouldPlay(session, spell)).toBeLessThan(0);
    });
  });

  describe('Inner Focus', () => {
    it('is worthless without an exhausted ally', async () => {
      const session = await start();
      await addMinion(session, p1, LEFT, 0);
      const spell = await addSpell(session, 'innerFocus');

      expect(shouldPlay(session, spell)).toBe(0);
    });

    it('readies the exhausted ally', async () => {
      const session = await start();
      const ready = await addMinion(session, p1, LEFT, 0);
      const exhausted = await addMinion(session, p1, LEFT, 1);
      await exhausted.exhaust();
      const spell = await addSpell(session, 'innerFocus');

      expect(shouldPlay(session, spell)).toBeGreaterThan(0);
      await playWithAiTarget(session, spell);

      expect(exhausted.isExhausted).toBe(false);
      expect(ready.isExhausted).toBe(false);
    });
  });
});
