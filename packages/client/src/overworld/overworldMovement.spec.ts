import { describe, expect, it } from 'vitest';
import {
  NPC_PLACEMENTS,
  PLAYER_SPAWN,
  WORLD_HEIGHT,
  WORLD_WIDTH,
  type Point
} from './overworldMap';
import { canStandAt, findNpcInRange, walk } from './overworldMovement';

const STEP = 4;

/** Every position the player can walk to from the spawn, on a grid of STEP pixels. */
const getReachablePositions = () => {
  const reachable: Point[] = [];
  const seen = new Set<string>();
  const queue: Point[] = [PLAYER_SPAWN];
  while (queue.length) {
    const position = queue.pop()!;
    const key = `${position.x}:${position.y}`;
    if (seen.has(key) || !canStandAt(position)) continue;
    seen.add(key);
    reachable.push(position);
    queue.push(
      { x: position.x + STEP, y: position.y },
      { x: position.x - STEP, y: position.y },
      { x: position.x, y: position.y + STEP },
      { x: position.x, y: position.y - STEP }
    );
  }
  return reachable;
};

describe('overworld movement', () => {
  it('spawns the player on free ground', () => {
    expect(canStandAt(PLAYER_SPAWN)).toBe(true);
  });

  it.each(NPC_PLACEMENTS.map(npc => npc.id))(
    'lets the player walk up to %s',
    id => {
      const isReachable = getReachablePositions().some(
        position => findNpcInRange(position)?.id === id
      );
      expect(isReachable).toBe(true);
    }
  );

  it('keeps the player on the island', () => {
    for (const { x, y } of getReachablePositions()) {
      expect(x).toBeGreaterThan(0);
      expect(x).toBeLessThan(WORLD_WIDTH);
      expect(y).toBeGreaterThan(0);
      expect(y).toBeLessThan(WORLD_HEIGHT);
    }
  });

  it('walks as fast diagonally as straight', () => {
    const straight = walk(PLAYER_SPAWN, ['down'], 0.05);
    const diagonal = walk(PLAYER_SPAWN, ['down', 'right'], 0.05);
    const distanceTo = ({ x, y }: Point) =>
      Math.hypot(x - PLAYER_SPAWN.x, y - PLAYER_SPAWN.y);
    expect(distanceTo(straight)).toBeGreaterThan(0);
    expect(distanceTo(diagonal)).toBeCloseTo(distanceTo(straight));
  });

  it('slides along an obstacle instead of stopping', () => {
    // just under the flower bed, which blocks the way up
    let position: Point = { x: 320, y: 230 };
    for (let i = 0; i < 40; i++) position = walk(position, ['up'], 0.05);
    const blockedAt = position.y;

    position = walk(position, ['up', 'left'], 0.05);
    expect(position.y).toBe(blockedAt);
    expect(position.x).toBeLessThan(320);
  });

  it('stays in place when opposite directions are held', () => {
    expect(walk(PLAYER_SPAWN, ['left', 'right'], 0.05)).toEqual(PLAYER_SPAWN);
  });
});
