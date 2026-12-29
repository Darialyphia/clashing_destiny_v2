import { describe, expect, it, vi } from 'vitest';
import type { CardDesign } from '@game/api';

vi.mock('@/assets', () => ({
  sprites: {
    'cards/minions/celebrant': {},
    'cards/minions/unused-one': {},
    'cards/spells/fireball': {}
  }
}));
const { designBlueprint, DESIGN_SPRITE_IDS, EMPTY_DESIGN } = await import(
  './card-design'
);

const blueprint = (design: Partial<CardDesign>) =>
  designBlueprint('id', { ...EMPTY_DESIGN, ...design });

describe('card designs', () => {
  it('offer the minions, the ones no card has first', () => {
    expect(DESIGN_SPRITE_IDS).toEqual([
      'minions/unused-one',
      'minions/celebrant'
    ]);
  });

  it('show unknown tags as text', () => {
    expect(
      blueprint({
        description: '<img src=x onerror=alert(1)> and <rt-mana>1</rt-mana>'
      }).description
    ).toBe('&lt;img src=x onerror=alert(1)> and <rt-mana>1</rt-mana>');
  });

  it('keep the space between two tags', () => {
    const { description } = blueprint({
      description: '<rt-card>A</rt-card> <rt-card>B</rt-card>'
    });
    expect(description).toMatch(/<\/rt-card>\u200B <rt-card>/);
  });

  it('show another sprite when theirs is gone', () => {
    expect(blueprint({ spriteId: 'minions/gone' }).art.default.sprite).toBe(
      'minions/unused-one'
    );
  });
});
