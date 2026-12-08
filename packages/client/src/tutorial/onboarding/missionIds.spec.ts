import { describe, expect, it } from 'vitest';
import { TUTORIAL_MISSION_IDS } from '@game/api';
import { missions } from '@/pages/missions';

describe('tutorial missions', () => {
  it('match the missions the API records, in order', () => {
    expect(missions.map(mission => mission.id)).toEqual([
      ...TUTORIAL_MISSION_IDS
    ]);
  });
});
