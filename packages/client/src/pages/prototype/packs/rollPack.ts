import { BOOSTER_PACKS_CATALOG } from '@game/api';
import type { CardBlueprint } from '@game/engine/src/card/card-blueprint';
import {
  CARD_KINDS,
  RARITIES,
  type Rarity
} from '@game/engine/src/card/card.enums';
import { CARDS_DICTIONARY } from '@game/engine/src/card/sets';
import { rarityRank } from '@/card/components/packV2/packRarity';
import { POOL } from '../prototypeCollection';

/** the pack of the game: its size, its odds and its rerolls */
export const PACK = BOOSTER_PACKS_CATALOG.CORE_STANDARD;

type Contents = ReturnType<typeof PACK.getContents>;
export type PulledCard = { blueprint: CardBlueprint; isFoil: boolean };

/** what the next pack holds at best. Only the prototype can ask for it */
export const LUCKS = [
  { id: 'real', label: 'Real odds', best: null, isFoil: false },
  { id: 'rare', label: 'Rare', best: RARITIES.RARE, isFoil: false },
  { id: 'epic', label: 'Epic', best: RARITIES.EPIC, isFoil: false },
  {
    id: 'legendary',
    label: 'Legendary',
    best: RARITIES.LEGENDARY,
    isFoil: false
  },
  {
    id: 'foil',
    label: 'Foil legendary',
    best: RARITIES.LEGENDARY,
    isFoil: true
  }
] as const satisfies {
  id: string;
  label: string;
  best: Rarity | null;
  isFoil: boolean;
}[];
export type Luck = (typeof LUCKS)[number]['id'];

const shuffle = <T>(items: T[]) => {
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items;
};

const toCard = ({ blueprintId, isFoil }: Contents[number]): PulledCard => ({
  blueprint: CARDS_DICTIONARY[blueprintId],
  isFoil
});

const pickOf = (rarity: Rarity, taken: Contents) => {
  const free = POOL.filter(
    card =>
      card.rarity === rarity &&
      card.setId === PACK.set &&
      !taken.some(({ blueprintId }) => blueprintId === card.id)
  );
  // minions make the better show, but not the only one
  const minions = free.filter(card => card.kind === CARD_KINDS.MINION);
  const pool = Math.random() < 0.85 && minions.length ? minions : free;
  return pool[Math.floor(Math.random() * pool.length)].id;
};

export const rollPack = (luck: Luck) => {
  const contents = PACK.getContents();
  const { best, isFoil } = LUCKS.find(({ id }) => id === luck)!;
  if (best) {
    const limit = rarityRank(best);
    contents.forEach((card, slot) => {
      if (rarityRank(CARDS_DICTIONARY[card.blueprintId].rarity) < limit) return;
      contents[slot] = {
        blueprintId: pickOf(RARITIES.RARE, contents),
        isFoil: card.isFoil
      };
    });
    contents[0] = { blueprintId: pickOf(best, contents), isFoil };
    // the steps of the ladder below the best one
    if (best === RARITIES.LEGENDARY) {
      contents[1] = {
        blueprintId: pickOf(RARITIES.EPIC, contents),
        isFoil: false
      };
    }
  }
  shuffle(contents);

  return {
    cards: contents.map(toCard),
    reroll: (slot: number) => toCard(PACK.rerollCard(contents, slot).to)
  };
};
export type RolledPack = ReturnType<typeof rollPack>;
