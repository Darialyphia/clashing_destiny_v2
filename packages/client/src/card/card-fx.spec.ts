import { describe, expect, it } from 'vitest';
import { assets, sprites } from '@/assets';

// fx are functions that need a game to run: the sprites they name are read from the code instead
const blueprints = import.meta.glob(
  '../../../engine/src/card/{sprite-fx,sets/**/*}.ts',
  {
    eager: true,
    query: 'raw',
    import: 'default'
  }
) as Record<string, string>;

const used = Object.entries(blueprints).flatMap(([path, source]) =>
  [
    ...source.matchAll(/\bsprite: '(fx?\d*_[^']+)',\s+animation: '([^']+)'/g)
  ].map(([, sprite, animation]) => ({ path, sprite, animation }))
);

describe('card fx', () => {
  it('all have a sprite with their animation in assets/fx', () => {
    // read the way the client plays them, not from the files
    const missing = used.filter(
      ({ sprite, animation }) =>
        !assets[`fx/${sprite}`] ||
        !sprites[`fx/${sprite}`]?.animations[animation]
    );

    expect(used.length).toBeGreaterThan(0);
    expect(missing).toEqual([]);
  });
});
