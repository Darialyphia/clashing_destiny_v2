export type Point = { x: number; y: number };
export type Rect = Point & { width: number; height: number };

export const TILE_SIZE = 16;

/**
 * The walkable area, drawn over assets/overworld/ground.png.
 * `.` grass, `=` path, `s` sand, `f` flower bed (blocked), a space is the void around the island.
 */
const TILES = [
  '                                        ',
  '                                        ',
  '                                        ',
  '                                        ',
  '        ........................        ',
  '      ............................      ',
  '    ................................    ',
  '   ..................................   ',
  '  ....................................  ',
  '  ......==.........ff.........==......  ',
  '  ......===.....=ffffff=.....===......  ',
  ' ........===...=ffffffff=...===........ ',
  ' .........===..==ffffff==..===......... ',
  ' ..........==================.......... ',
  ' .........====================......... ',
  ' .......====....========....====....... ',
  ' .....===..........==..........===..... ',
  '  ....=............==............=....  ',
  '  .................==.................  ',
  '  .......sssss.=========..............  ',
  '   .....sssssss===.==.=====..........   ',
  '    ....sssssss....==....===........    ',
  '      ...sssss.....==.............      ',
  '        ...........==...........        ',
  '                   ==                   ',
  '                   ==                   ',
  '                                        ',
  '                                        '
];
const BLOCKED_TILES = new Set([' ', 'f']);

export const WORLD_WIDTH = TILES[0].length * TILE_SIZE;
export const WORLD_HEIGHT = TILES.length * TILE_SIZE;

type PropDefinition = {
  /** the pixel of the image that sits on the prop's position */
  anchor: Point;
  /** the solid parts, relative to the prop's position */
  colliders: Rect[];
};

/** A solid base centered on the prop's position, going up from it. */
const base = (width: number, height: number): Rect[] => [
  { x: -width / 2, y: -height, width, height }
];

const PROP_DEFINITIONS = {
  // its trunk stands in the flower bed, which already blocks the way
  'cherry-tree': { anchor: { x: 94, y: 157 }, colliders: [] },
  'arena-gate': { anchor: { x: 52, y: 88 }, colliders: base(76, 11) },
  torii: {
    anchor: { x: 44, y: 68 },
    colliders: [
      { x: -30, y: -6, width: 12, height: 6 },
      { x: 18, y: -6, width: 12, height: 6 }
    ]
  },
  lectern: { anchor: { x: 14, y: 27 }, colliders: base(16, 5) },
  hall: { anchor: { x: 60, y: 99 }, colliders: base(92, 30) },
  stall: { anchor: { x: 44, y: 68 }, colliders: base(78, 16) },
  crate: { anchor: { x: 13, y: 23 }, colliders: base(20, 9) },
  gifts: { anchor: { x: 36, y: 52 }, colliders: base(64, 14) },
  'dummy-blue': { anchor: { x: 14, y: 31 }, colliders: base(12, 5) },
  'dummy-red': { anchor: { x: 18, y: 31 }, colliders: base(12, 5) },
  'tree-round': { anchor: { x: 30, y: 72 }, colliders: base(16, 6) },
  'tree-tall': { anchor: { x: 26, y: 84 }, colliders: base(16, 6) },
  bush: { anchor: { x: 17, y: 21 }, colliders: base(28, 7) },
  'bush-flowers': { anchor: { x: 17, y: 21 }, colliders: base(28, 7) },
  rock: { anchor: { x: 16, y: 22 }, colliders: base(24, 9) },
  'rock-small': { anchor: { x: 10, y: 13 }, colliders: base(14, 6) },
  lantern: { anchor: { x: 10, y: 32 }, colliders: base(10, 5) }
} satisfies Record<string, PropDefinition>;

export type PropAsset = keyof typeof PROP_DEFINITIONS;
export type Prop = Point & { asset: PropAsset; anchor: Point };

const prop = (asset: PropAsset, x: number, y: number): Prop => ({
  asset,
  x,
  y,
  anchor: PROP_DEFINITIONS[asset].anchor
});

export const PROPS: Prop[] = [
  prop('cherry-tree', 320, 188),

  prop('torii', 152, 150),
  prop('lectern', 118, 174),
  prop('arena-gate', 490, 150),
  prop('hall', 104, 258),
  prop('stall', 544, 258),
  prop('crate', 596, 262),
  prop('dummy-blue', 158, 342),
  prop('dummy-red', 210, 342),
  prop('gifts', 452, 336),

  prop('lantern', 290, 352),
  prop('lantern', 350, 352),
  prop('lantern', 238, 200),
  prop('lantern', 402, 200),

  prop('tree-tall', 196, 104),
  prop('tree-round', 230, 92),
  prop('tree-round', 418, 94),
  prop('tree-tall', 546, 116),
  prop('tree-round', 66, 150),
  prop('tree-tall', 572, 152),
  prop('tree-round', 596, 182),
  prop('tree-round', 48, 300),
  prop('tree-tall', 98, 342),
  prop('tree-round', 526, 350),

  prop('bush-flowers', 212, 262),
  prop('bush', 428, 262),
  prop('bush', 270, 376),
  prop('bush-flowers', 372, 376),
  prop('bush-flowers', 116, 112),
  prop('bush', 430, 118),
  prop('rock', 482, 300),
  prop('rock-small', 262, 118),
  prop('rock-small', 398, 372),
  prop('rock', 34, 232)
];

export const OVERWORLD_NPC_IDS = {
  KALEOS: 'kaleos',
  ZIRIX: 'zirix',
  CALLIGRAPHER: 'calligrapher',
  CHRONOMANCER: 'chronomancer',
  PANDDO: 'panddo',
  AYMARA: 'aymara'
} as const;
export type OverworldNpcId =
  (typeof OVERWORLD_NPC_IDS)[keyof typeof OVERWORLD_NPC_IDS];

export type NpcPlacement = Point & { id: OverworldNpcId };

export const NPC_PLACEMENTS: NpcPlacement[] = [
  { id: OVERWORLD_NPC_IDS.KALEOS, x: 160, y: 174 },
  { id: OVERWORLD_NPC_IDS.ZIRIX, x: 452, y: 172 },
  { id: OVERWORLD_NPC_IDS.CALLIGRAPHER, x: 134, y: 276 },
  { id: OVERWORLD_NPC_IDS.CHRONOMANCER, x: 184, y: 326 },
  { id: OVERWORLD_NPC_IDS.PANDDO, x: 510, y: 274 },
  { id: OVERWORLD_NPC_IDS.AYMARA, x: 408, y: 334 }
];

export const PLAYER_SPAWN: Point = { x: 320, y: 250 };

// goes a bit lower than their feet, so that the player doesn't stand on top of them
const NPC_COLLIDER = { x: -8, y: -6, width: 16, height: 14 };

const COLLIDERS: Rect[] = [
  ...PROPS.flatMap(({ asset, x, y }) =>
    PROP_DEFINITIONS[asset].colliders.map(rect => ({
      ...rect,
      x: x + rect.x,
      y: y + rect.y
    }))
  ),
  ...NPC_PLACEMENTS.map(({ x, y }) => ({
    ...NPC_COLLIDER,
    x: x + NPC_COLLIDER.x,
    y: y + NPC_COLLIDER.y
  }))
];

const isTileBlocked = (x: number, y: number) => {
  const tile = TILES[Math.floor(y / TILE_SIZE)]?.[Math.floor(x / TILE_SIZE)];
  return !tile || BLOCKED_TILES.has(tile);
};

/** Whether nothing solid is inside the area. */
export const isAreaFree = (area: Rect) => {
  const right = area.x + area.width;
  const bottom = area.y + area.height;

  // the area is smaller than a tile, so its corners are enough
  const isOnBlockedTile =
    isTileBlocked(area.x, area.y) ||
    isTileBlocked(right, area.y) ||
    isTileBlocked(area.x, bottom) ||
    isTileBlocked(right, bottom);
  if (isOnBlockedTile) return false;

  return !COLLIDERS.some(
    rect =>
      area.x < rect.x + rect.width &&
      right > rect.x &&
      area.y < rect.y + rect.height &&
      bottom > rect.y
  );
};
