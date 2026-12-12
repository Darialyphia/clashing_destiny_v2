import {
  isAreaFree,
  NPC_PLACEMENTS,
  type NpcPlacement,
  type Point
} from './overworldMap';

export type Direction = 'up' | 'down' | 'left' | 'right';

const WALK_SPEED = 92; // px per second
const TALK_RANGE = 40;
const PLAYER_COLLIDER = { width: 10, height: 5 };

const DIRECTION_VECTORS: Record<Direction, Point> = {
  up: { x: 0, y: -1 },
  down: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 }
};

/** Whether the player can stand there. A position is the point between their feet. */
export const canStandAt = ({ x, y }: Point) =>
  isAreaFree({
    ...PLAYER_COLLIDER,
    x: x - PLAYER_COLLIDER.width / 2,
    y: y - PLAYER_COLLIDER.height
  });

/** Where the player ends up after walking for `seconds`. Each axis is checked alone, to slide along obstacles. */
export const walk = (
  from: Point,
  directions: Iterable<Direction>,
  seconds: number
): Point => {
  let dx = 0;
  let dy = 0;
  for (const direction of directions) {
    dx += DIRECTION_VECTORS[direction].x;
    dy += DIRECTION_VECTORS[direction].y;
  }
  if (dx === 0 && dy === 0) return from;

  const distance = (WALK_SPEED * seconds) / Math.hypot(dx, dy);
  const position = { ...from };

  const x = position.x + dx * distance;
  if (canStandAt({ x, y: position.y })) position.x = x;
  const y = position.y + dy * distance;
  if (canStandAt({ x: position.x, y })) position.y = y;

  return position;
};

/** The closest NPC the player can talk to from there. */
export const findNpcInRange = (position: Point): NpcPlacement | null => {
  let closest: NpcPlacement | null = null;
  let closestDistance = TALK_RANGE;
  for (const npc of NPC_PLACEMENTS) {
    const distance = Math.hypot(npc.x - position.x, npc.y - position.y);
    if (distance > closestDistance) continue;
    closest = npc;
    closestDistance = distance;
  }
  return closest;
};
