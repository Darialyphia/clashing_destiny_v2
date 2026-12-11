import { describe, expect, it } from 'vitest';
import { canHaveReplay } from '../src/convex/game/gameReplays';

describe('canHaveReplay', () => {
  it.each(['matchmaking', 'lobby'] as const)('keeps the replay of a finished %s game', type => {
    expect(canHaveReplay({ type, status: 'FINISHED' })).toBe(true);
  });

  it.each(['friendly_challenge', undefined] as const)(
    'keeps no replay of a finished %s game',
    type => {
      expect(canHaveReplay({ type, status: 'FINISHED' })).toBe(false);
    }
  );

  it.each(['INITIALIZING', 'WAITING_FOR_PLAYERS', 'ONGOING', 'CANCELLED'] as const)(
    'keeps no replay of a %s game',
    status => {
      expect(canHaveReplay({ type: 'matchmaking', status })).toBe(false);
    }
  );
});
