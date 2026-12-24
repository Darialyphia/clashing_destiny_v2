import { describe, expect, it } from 'vitest';
import type { CardChange } from '@game/api';
import { summarizeCardChange, toPlainText } from './card-change-summary';
import { diffText } from './text-diff';

// removed text between [], added text between {}
const diff = (before: string, after: string) =>
  diffText(before, after)
    .map(({ type, text }) =>
      type === 'removed' ? `[${text}]` : type === 'added' ? `{${text}}` : text
    )
    .join('');

describe('diffText', () => {
  it('points out the words that changed', () => {
    expect(
      diff(
        'Loyalty 1. Take control of an enemy minion and place it on your side. You lose 1 influence here.',
        'Take control of an enemy minion, exhaust it, and place it on your side. You lose 2 influence here.'
      )
    ).toBe(
      '[Loyalty 1.] Take control of an enemy minion{, exhaust it,} and place it on your side. You lose [1] {2} influence here.'
    );
  });

  it('keeps stat changes in one piece', () => {
    expect(
      diff('While here, I have +1/+1/+1.', 'While here, I have +1/+1/+2.')
    ).toBe('While here, I have [+1/+1/+1] {+1/+1/+2}.');
  });

  it('replaces a text that was mostly rewritten as a whole', () => {
    expect(
      diff('Empower or Disempower a minion.', 'You may draw a card.')
    ).toBe('[Empower or Disempower a minion.] {You may draw a card.}');
  });

  it('adds and removes whole texts', () => {
    expect(diff('', 'Draw a card.')).toBe('{Draw a card.}');
    expect(diff('Draw a card.', '')).toBe('[Draw a card.]');
  });

  it('ignores case and punctuation', () => {
    expect(diff('While ready When I die', 'While ready, when I die')).toBe('');
  });
});

describe('toPlainText', () => {
  it('puts badges and icons into words', () => {
    expect(
      toPlainText(
        '<rt-keyword>Protector</rt-keyword>.<br/>\n <rt-location locations="battlefield"></rt-location> <rt-timing>Once per turn</rt-timing>When I die, pay <rt-mana>1</rt-mana> to summon two <rt-card>Egg</rt-card>s.'
      )
    ).toBe(
      'Protector. In battlefield: Once per turn: When I die, pay 1 mana to summon two Eggs.'
    );
  });

  it('does not double the colon after a badge', () => {
    expect(toPlainText('<rt-trigger>On Score</rt-trigger> : Draw.')).toBe(
      'On Score: Draw.'
    );
  });
});

describe('summarizeCardChange', () => {
  const card: CardChange['before'] = {
    name: 'Cinder Ifrit',
    description: 'Draw a card.',
    kind: 'MINION',
    rarity: 'rare',
    factionId: 'MAGMAR',
    manaCost: 5,
    manaSupply: 1,
    atk: 6,
    maxHp: 6,
    commandment: 2,
    durability: null,
    abilities: []
  };

  it('lists the stats that changed', () => {
    expect(
      summarizeCardChange(card, { ...card, maxHp: 5, manaCost: 6 })
    ).toEqual({
      stats: [
        { label: 'Cost', before: '5', after: '6' },
        { label: 'Health', before: '6', after: '5' }
      ],
      texts: []
    });
  });

  it('includes the cost of abilities', () => {
    const ability = {
      id: 'a',
      manaCost: 1,
      description: 'Summon an Egg.',
      shouldExhaust: true
    };

    expect(
      summarizeCardChange(
        { ...card, abilities: [ability] },
        { ...card, abilities: [{ ...ability, manaCost: 0 }] }
      ).texts
    ).toEqual([
      [
        { type: 'same', text: 'Exhaust' },
        { type: 'removed', text: ', 1 mana' },
        { type: 'same', text: ': Summon an Egg.' }
      ]
    ]);
  });
});
