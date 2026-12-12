import { describe, expect, it } from 'vitest';
import { CARDS_DICTIONARY } from '@game/engine/src/card/sets';
import { assets } from '@/assets';

describe('card sounds', () => {
  it('all have a file in assets/sfx', () => {
    const missing = Object.values(CARDS_DICTIONARY).flatMap(card =>
      Object.entries(('sounds' in card && card.sounds) || {})
        .filter(([, id]) => !assets[`sfx/${id}`])
        .map(([key, id]) => `${card.id} ${key}: ${id}`)
    );

    expect(missing).toEqual([]);
  });
});
