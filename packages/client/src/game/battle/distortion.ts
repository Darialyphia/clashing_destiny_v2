import type { VFXDistortion } from '@game/engine/src/game/systems/vfx.system';
import type { StagePoint } from './useBattleStage';

type Shape = VFXDistortion['shape'];

/** Pixels of the image that tells where each point is taken from. */
const SIZE = 128;

/**
 * For each point of a disc of radius 1, which one is drawn there instead.
 * They stay in place at the edge, that must not be seen, and in the same order: the image would fold over itself.
 */
const SOURCES: Record<
  Shape,
  (point: StagePoint, distance: number) => StagePoint
> = {
  vortex: ({ x, y }, distance) => {
    const angle = 2.2 * (1 - distance) ** 1.5;
    const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
    return { x: x * cos - y * sin, y: x * sin + y * cos };
  },
  shockwave: ({ x, y }, distance) => {
    const ring = Math.max(0, 1 - Math.abs(distance - 0.7) / 0.3);
    const push = 1 - 0.24 * ring ** 2 * (3 - 2 * ring);
    return { x: x * push, y: y * push };
  },
  bubble: ({ x, y }, distance) => {
    const zoom = 0.55 + 0.45 * distance ** 3;
    return { x: x * zoom, y: y * zoom };
  }
};

/**
 * Its red and its green are how far each point is taken from, on both axes: gray is right there.
 * `reach` is the furthest it goes, in radiuses.
 */
const makeMap = (shape: Shape) => {
  const canvas = document.createElement('canvas');
  canvas.width = SIZE;
  canvas.height = SIZE;
  const context = canvas.getContext('2d')!;
  const image = context.createImageData(SIZE, SIZE);
  const moves = Array.from({ length: SIZE * SIZE }, (_, index) => {
    const x = (((index % SIZE) + 0.5) / SIZE) * 2 - 1;
    const y = ((Math.floor(index / SIZE) + 0.5) / SIZE) * 2 - 1;
    const distance = Math.hypot(x, y);
    if (distance >= 1) return { x: 0, y: 0 };
    const source = SOURCES[shape]({ x, y }, distance);
    return { x: source.x - x, y: source.y - y };
  });
  const reach = moves.reduce(
    (max, { x, y }) => Math.max(max, Math.abs(x), Math.abs(y)),
    0
  );
  const toByte = (move: number) => Math.round((move / reach / 2 + 0.5) * 255);
  for (const [index, { x, y }] of moves.entries()) {
    image.data.set([toByte(x), toByte(y), 128, 255], index * 4);
  }
  context.putImageData(image, 0, 0);
  return { url: canvas.toDataURL(), reach };
};

const maps = new Map<Shape, ReturnType<typeof makeMap>>();
export const getDistortionMap = (shape: Shape) => {
  const map = maps.get(shape) ?? makeMap(shape);
  maps.set(shape, map);
  return map;
};

/** The others say that they can, and draw nothing. */
export const CAN_DISTORT =
  /Chrome\//.test(navigator.userAgent) &&
  CSS.supports('backdrop-filter', 'url(#a)');
/** It takes a moment the first time: better before the effect than during it. */
export const prepareDistortion = (shape: Shape) => {
  if (CAN_DISTORT) getDistortionMap(shape);
};
