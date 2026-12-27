// A pane of glass cut into pieces around the point where it was hit. Everything is in percents of the screen.

export type Spot = { x: number; y: number };
export type Shard = {
  points: Spot[];
  /** the box around it */
  left: number;
  top: number;
  width: number;
  height: number;
  /** where it flies, away from the blow */
  angle: number;
  /** how far from the blow it was, from 0 to 1 */
  distance: number;
};

const RAYS = 11;
/** in percents of the screen's height. The last one is out of the screen */
const RINGS = [12, 32, 70, 300];

const random = (min: number, max: number) => min + Math.random() * (max - min);

/** keeps the part of a shape that is inside a convex one (Sutherland–Hodgman) */
const intersect = (shape: Spot[], convex: Spot[]) =>
  convex.reduce((points, from, index) => {
    const to = convex[(index + 1) % convex.length];
    const depthOf = ({ x, y }: Spot) =>
      (to.x - from.x) * (y - from.y) - (to.y - from.y) * (x - from.x);
    return points.flatMap((point, i) => {
      const next = points[(i + 1) % points.length];
      const depth = depthOf(point);
      const nextDepth = depthOf(next);
      const kept = depth >= 0 ? [point] : [];
      if (depth >= 0 === nextDepth >= 0) return kept;
      const ratio = depth / (depth - nextDepth);
      return [
        ...kept,
        {
          x: point.x + (next.x - point.x) * ratio,
          y: point.y + (next.y - point.y) * ratio
        }
      ];
    });
  }, shape);

/** `pane` goes clockwise, `aspect` is the width of the screen over its height */
export const breakGlass = (
  pane: Spot[],
  origin: Spot,
  aspect: number
): Shard[] => {
  const angles = Array.from(
    { length: RAYS },
    (_, i) => ((i + random(-0.3, 0.3)) / RAYS) * Math.PI * 2
  );
  const corners = [
    angles.map(() => origin),
    ...RINGS.map(radius =>
      angles.map(angle => {
        const reach = radius * random(0.8, 1.25);
        return {
          x: origin.x + (Math.cos(angle) * reach) / aspect,
          y: origin.y + Math.sin(angle) * reach
        };
      })
    )
  ];

  return RINGS.flatMap((_, ring) =>
    angles.flatMap((_, ray) => {
      const next = (ray + 1) % RAYS;
      const cell = [
        corners[ring][ray],
        corners[ring + 1][ray],
        corners[ring + 1][next],
        ...(ring ? [corners[ring][next]] : [])
      ];
      const points = intersect(cell, pane);
      if (points.length < 3) return [];
      const xs = points.map(({ x }) => x);
      const ys = points.map(({ y }) => y);
      const left = Math.min(...xs);
      const top = Math.min(...ys);
      const width = Math.max(...xs) - left;
      const height = Math.max(...ys) - top;
      return [
        {
          points,
          left,
          top,
          width,
          height,
          angle: Math.atan2(
            top + height / 2 - origin.y,
            (left + width / 2 - origin.x) * aspect
          ),
          distance: ring / (RINGS.length - 1)
        }
      ];
    })
  );
};
