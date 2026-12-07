/** Where a card sits, relative to the middle of the card layer. */
export type CardSlot = {
  x: number;
  y: number;
  z: number;
  rotateZ: number;
  scale: number;
};

export type Viewport = { width: number; height: number };

const CARD_WIDTH = 127 * 2;
const CARD_HEIGHT = 184 * 2;

/** The face-down cards fan out in an arc in front of the altar, with depth. */
export const arcSlots = (
  count: number,
  { width, height }: Viewport
): CardSlot[] => {
  // cards stay parallel: rotating neighbours towards each other makes them cut through each other
  const overlap = 0.9;
  const scale = Math.min(
    1,
    (width * 0.92) / (CARD_WIDTH * (1 + (count - 1) * overlap)),
    (height * 0.48) / CARD_HEIGHT
  );
  const step = CARD_WIDTH * scale * overlap;
  const half = (count - 1) / 2;

  return Array.from({ length: count }, (_, index) => {
    // -1 on the left end, 1 on the right end
    const t = half ? (index - half) / half : 0;
    return {
      x: (index - half) * step,
      y: -height * 0.06 + t * t * CARD_HEIGHT * scale * 0.22,
      z: -Math.abs(t) * 140,
      rotateZ: t * 8,
      scale
    };
  });
};

/** Once every card is revealed, they settle into a grid of up to 4 columns. */
export const gridSlots = (
  count: number,
  { width, height }: Viewport
): CardSlot[] => {
  const columns = Math.min(4, count);
  const rows = Math.ceil(count / columns);
  const gap = 24;
  const scale = Math.min(
    1,
    (width * 0.86 - gap * (columns - 1)) / (columns * CARD_WIDTH),
    (height * 0.8 - gap * (rows - 1)) / (rows * CARD_HEIGHT)
  );
  const cellWidth = CARD_WIDTH * scale + gap;
  const cellHeight = CARD_HEIGHT * scale + gap;

  return Array.from({ length: count }, (_, index) => {
    const column = index % columns;
    const row = Math.floor(index / columns);
    return {
      x: (column - (columns - 1) / 2) * cellWidth,
      y: (row - (rows - 1) / 2) * cellHeight,
      z: 0,
      rotateZ: 0,
      scale
    };
  });
};

export const slotTransform = (slot: CardSlot) =>
  `translate3d(${slot.x}px, ${slot.y}px, ${slot.z}px) rotateZ(${slot.rotateZ}deg) scale(${slot.scale})`;
