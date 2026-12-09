import { describe, expect, it } from 'vitest';
import { computeProfileStats } from '../src/convex/profile/profileStats';

describe('computeProfileStats', () => {
  it('counts games and wins and computes the win rate', () => {
    const stats = computeProfileStats([
      { result: 'victory', factionId: 'LYONAR' },
      { result: 'defeat', factionId: 'LYONAR' },
      { result: 'victory', factionId: 'LYONAR' },
      { result: 'draw', factionId: 'LYONAR' }
    ]);

    expect(stats.gamesPlayed).toBe(4);
    expect(stats.wins).toBe(2);
    expect(stats.winRate).toBe(0.5);
  });

  it('finds the Deck Faction played in the most games', () => {
    const stats = computeProfileStats([
      { result: 'victory', factionId: 'SONGHAI' },
      { result: 'defeat', factionId: 'VANAR' },
      { result: 'defeat', factionId: 'VANAR' },
      { result: 'victory', factionId: 'SONGHAI' },
      { result: 'victory', factionId: 'VANAR' }
    ]);

    expect(stats.mostPlayedFactionId).toBe('VANAR');
  });

  // records are listed newest first
  it('breaks a tie with the Deck Faction played most recently', () => {
    const stats = computeProfileStats([
      { result: 'defeat', factionId: 'MAGMAR' },
      { result: 'victory', factionId: 'LYONAR' },
      { result: 'victory', factionId: 'LYONAR' },
      { result: 'defeat', factionId: 'MAGMAR' }
    ]);

    expect(stats.mostPlayedFactionId).toBe('MAGMAR');
  });

  it('counts games without a recorded Deck Faction but ignores them for the most played one', () => {
    const stats = computeProfileStats([
      { result: 'victory', factionId: null },
      { result: 'victory', factionId: null },
      { result: 'defeat', factionId: 'ABYSSIAN' }
    ]);

    expect(stats.gamesPlayed).toBe(3);
    expect(stats.mostPlayedFactionId).toBe('ABYSSIAN');
  });

  it('has no most played faction when no game recorded one', () => {
    expect(
      computeProfileStats([{ result: 'victory', factionId: null }]).mostPlayedFactionId
    ).toBeNull();
  });

  it('has no win rate and no most played faction before the first game', () => {
    expect(computeProfileStats([])).toEqual({
      gamesPlayed: 0,
      wins: 0,
      winRate: null,
      mostPlayedFactionId: null
    });
  });
});
