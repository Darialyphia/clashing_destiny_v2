import { describe, expect, it } from 'vitest';
import { getOnboardingProgress } from './onboardingProgress';

const missions = [
  { id: 'first', name: 'Mission 1' },
  { id: 'second', name: 'Mission 2' },
  { id: 'third', name: 'Mission 3' }
];

describe('getOnboardingProgress', () => {
  it('offers the first mission to a new account', () => {
    const progress = getOnboardingProgress(missions, []);

    expect(progress.isComplete).toBe(false);
    expect(progress.nextMission?.id).toBe('first');
    expect(progress.completedCount).toBe(0);
    expect(progress.missions.map(m => m.isCompleted)).toEqual([
      false,
      false,
      false
    ]);
  });

  it('offers the earliest mission not done yet', () => {
    const progress = getOnboardingProgress(missions, ['second']);

    expect(progress.nextMission?.id).toBe('first');
    expect(progress.completedCount).toBe(1);
    expect(progress.missions.map(m => m.isCompleted)).toEqual([
      false,
      true,
      false
    ]);
  });

  it('ignores completed ids that are not missions', () => {
    const progress = getOnboardingProgress(missions, ['first', 'old-mission']);

    expect(progress.completedCount).toBe(1);
    expect(progress.nextMission?.id).toBe('second');
  });

  it('is complete once every mission is done', () => {
    const progress = getOnboardingProgress(missions, [
      'third',
      'first',
      'second'
    ]);

    expect(progress.isComplete).toBe(true);
    expect(progress.nextMission).toBeUndefined();
    expect(progress.completedCount).toBe(3);
  });

  it('reveals only the completed missions and the next one', () => {
    const progress = getOnboardingProgress(missions, ['first']);

    expect(progress.missions.map(m => m.status)).toEqual([
      'completed',
      'next',
      'locked'
    ]);
  });

  it('reveals a mission completed out of order', () => {
    const progress = getOnboardingProgress(missions, ['second']);

    expect(progress.missions.map(m => m.status)).toEqual([
      'next',
      'completed',
      'locked'
    ]);
  });

  it('stays complete for an account that won the last mission before another one was added', () => {
    const progress = getOnboardingProgress(missions, ['first', 'third']);

    expect(progress.isComplete).toBe(true);
    expect(progress.nextMission).toBeUndefined();
    expect(progress.completedCount).toBe(3);
  });
});
