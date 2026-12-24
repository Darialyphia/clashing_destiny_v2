import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { StoredCardSnapshot } from '../src/convex/balance/balance.schemas';
import { hasBalanceChange } from '../src/convex/balance/hasBalanceChange';
import type {
  CardChangeReadRepository,
  CardChangeRepository
} from '../src/convex/balance/repositories/cardChange.repository';
import type { CardSnapshotRepository } from '../src/convex/balance/repositories/cardSnapshot.repository';
import { GetRecentCardChangesUseCase } from '../src/convex/balance/usecases/getRecentCardChanges.usecase';
import { RecordCardsUseCase } from '../src/convex/balance/usecases/recordCards.usecase';

const ifrit = (overrides: Partial<StoredCardSnapshot> = {}): StoredCardSnapshot => ({
  name: 'Cinder Ifrit',
  description: '<rt-trigger>On Enter</rt-trigger> Deal 2 damage.',
  kind: 'MINION',
  rarity: 'rare',
  factionId: 'MAGMAR',
  manaCost: 5,
  manaSupply: 1,
  atk: 6,
  maxHp: 6,
  commandment: 2,
  durability: null,
  abilities: [],
  ...overrides
});

const day = (date: string) => Date.parse(`${date}T00:00:00.000Z`);

type SnapshotRow = {
  _id: string;
  cardId: string;
  addedOn: number;
  snapshot: StoredCardSnapshot;
};
type ChangeRow = {
  _id: string;
  cardId: string;
  day: number;
  before: StoredCardSnapshot | null;
  after: StoredCardSnapshot;
  isHidden: boolean;
};

const setup = () => {
  const snapshots: SnapshotRow[] = [];
  let changes: ChangeRow[] = [];
  let nextId = 0;

  const cardSnapshotRepo = {
    getFirstDay: async () =>
      snapshots.length ? Math.min(...snapshots.map(row => row.addedOn)) : null,
    getByCardId: async (cardId: string) =>
      snapshots.find(row => row.cardId === cardId) ?? null,
    create: async (input: Omit<SnapshotRow, '_id'>) => {
      snapshots.push({ _id: `${nextId++}`, ...input });
    },
    update: async (id: string, snapshot: StoredCardSnapshot) => {
      const index = snapshots.findIndex(row => row._id === id);
      snapshots[index] = { ...snapshots[index], snapshot };
    }
  } as unknown as CardSnapshotRepository;

  const cardChangeRepo = {
    getByDayAndCardId: async (day: number, cardId: string) =>
      changes.find(row => row.day === day && row.cardId === cardId) ?? null,
    create: async (input: Omit<ChangeRow, '_id' | 'isHidden'>) => {
      changes.push({ _id: `${nextId++}`, ...input, isHidden: false });
    },
    updateAfter: async (id: string, after: StoredCardSnapshot) => {
      changes = changes.map(row => (row._id === id ? { ...row, after } : row));
    },
    delete: async (id: string) => {
      changes = changes.filter(row => row._id !== id);
    }
  } as unknown as CardChangeRepository;

  const cardChangeReadRepo = {
    getSince: async (day: number) =>
      changes.filter(row => row.day >= day).sort((a, b) => b.day - a.day)
  } as unknown as CardChangeReadRepository;

  return {
    hideAll: () => {
      changes = changes.map(row => ({ ...row, isHidden: true }));
    },
    deploy: async (date: string, cards: Record<string, StoredCardSnapshot>) => {
      vi.setSystemTime(new Date(date));
      await new RecordCardsUseCase({ cardSnapshotRepo, cardChangeRepo }).execute({
        cards: Object.entries(cards).map(([cardId, snapshot]) => ({ cardId, snapshot }))
      });
    },
    recentChanges: () => new GetRecentCardChangesUseCase({ cardChangeReadRepo }).execute()
  };
};

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

describe('hasBalanceChange', () => {
  it('ignores the formatting and case of the text', () => {
    expect(
      hasBalanceChange(
        ifrit(),
        ifrit({
          description: '<rt-timing>On Enter</rt-timing><br/>\n  deal 2 damage.'
        })
      )
    ).toBe(false);
  });

  it('ignores the name and rarity', () => {
    expect(hasBalanceChange(ifrit(), ifrit({ name: 'Ifrit', rarity: 'epic' }))).toBe(
      false
    );
  });

  it('sees a change in the text, a stat or an ability', () => {
    const ability = { id: 'a', manaCost: 1, description: 'Draw.', shouldExhaust: true };

    expect(hasBalanceChange(ifrit(), ifrit({ description: 'Deal 3 damage.' }))).toBe(
      true
    );
    expect(hasBalanceChange(ifrit(), ifrit({ maxHp: 5 }))).toBe(true);
    expect(
      hasBalanceChange(
        ifrit({ abilities: [ability] }),
        ifrit({ abilities: [{ ...ability, manaCost: 2 }] })
      )
    ).toBe(true);
  });

  it('sees a change in a tag that is replaced by something players read', () => {
    expect(
      hasBalanceChange(
        ifrit({ description: '<rt-location locations="hand"></rt-location>' }),
        ifrit({ description: '<rt-location locations="base"></rt-location>' })
      )
    ).toBe(true);
  });
});

describe('card changes', () => {
  it('records nothing the first time cards are recorded', async () => {
    const { deploy, recentChanges } = setup();
    // cards are sent in several batches
    await deploy('2026-12-20T10:00:00Z', { ifrit: ifrit() });
    await deploy('2026-12-20T10:00:01Z', { elder: ifrit({ name: 'Elder' }) });

    expect(await recentChanges()).toEqual([]);
  });

  it('records changes from the day cards are first recorded', async () => {
    const { deploy, recentChanges } = setup();
    await deploy('2026-12-20T10:00:00Z', { ifrit: ifrit() });
    await deploy('2026-12-20T11:00:00Z', { ifrit: ifrit({ maxHp: 5 }) });

    expect((await recentChanges())[0].changes).toHaveLength(1);
  });

  it('collapses the changes made to a card over a day', async () => {
    const { deploy, recentChanges } = setup();
    await deploy('2026-12-20T10:00:00Z', { ifrit: ifrit() });
    await deploy('2026-12-21T09:00:00Z', { ifrit: ifrit({ maxHp: 4 }) });
    await deploy('2026-12-21T23:00:00Z', { ifrit: ifrit({ maxHp: 5, atk: 5 }) });

    expect(await recentChanges()).toEqual([
      {
        day: day('2026-12-21'),
        changes: [
          { cardId: 'ifrit', before: ifrit(), after: ifrit({ maxHp: 5, atk: 5 }) }
        ],
        newCards: []
      }
    ]);
  });

  it('forgets a change that is reverted the same day', async () => {
    const { deploy, recentChanges } = setup();
    await deploy('2026-12-20T10:00:00Z', { ifrit: ifrit() });
    await deploy('2026-12-21T09:00:00Z', { ifrit: ifrit({ maxHp: 4 }) });
    await deploy('2026-12-21T10:00:00Z', { ifrit: ifrit() });

    expect(await recentChanges()).toEqual([]);
  });

  it('keeps the changes of different days apart, most recent first', async () => {
    const { deploy, recentChanges } = setup();
    await deploy('2026-12-20T10:00:00Z', { ifrit: ifrit() });
    await deploy('2026-12-21T10:00:00Z', { ifrit: ifrit({ maxHp: 5 }) });
    await deploy('2026-12-22T10:00:00Z', { ifrit: ifrit({ maxHp: 4 }) });

    expect(await recentChanges()).toEqual([
      {
        day: day('2026-12-22'),
        changes: [
          { cardId: 'ifrit', before: ifrit({ maxHp: 5 }), after: ifrit({ maxHp: 4 }) }
        ],
        newCards: []
      },
      {
        day: day('2026-12-21'),
        changes: [{ cardId: 'ifrit', before: ifrit(), after: ifrit({ maxHp: 5 }) }],
        newCards: []
      }
    ]);
  });

  it('records a new card once, as of the end of the day it is added', async () => {
    const { deploy, recentChanges } = setup();
    const elder = ifrit({ name: 'Elder' });
    await deploy('2026-12-20T10:00:00Z', { ifrit: ifrit() });
    await deploy('2026-12-21T10:00:00Z', { ifrit: ifrit(), elder });
    await deploy('2026-12-21T11:00:00Z', { elder: { ...elder, maxHp: 5 } });
    // back to how it was added: it is still a new card
    await deploy('2026-12-21T12:00:00Z', { elder });

    expect(await recentChanges()).toEqual([
      {
        day: day('2026-12-21'),
        changes: [],
        newCards: [{ cardId: 'elder', snapshot: elder }]
      }
    ]);
  });

  it('records the changes made to a new card from the next day', async () => {
    const { deploy, recentChanges } = setup();
    const elder = ifrit({ name: 'Elder' });
    await deploy('2026-12-20T10:00:00Z', { ifrit: ifrit() });
    await deploy('2026-12-21T10:00:00Z', { elder });
    await deploy('2026-12-22T10:00:00Z', { elder: { ...elder, maxHp: 5 } });

    expect(await recentChanges()).toEqual([
      {
        day: day('2026-12-22'),
        changes: [{ cardId: 'elder', before: elder, after: { ...elder, maxHp: 5 } }],
        newCards: []
      },
      {
        day: day('2026-12-21'),
        changes: [],
        newCards: [{ cardId: 'elder', snapshot: elder }]
      }
    ]);
  });

  it('lists the last 14 days, today included', async () => {
    const { deploy, recentChanges } = setup();
    await deploy('2026-12-01T10:00:00Z', { ifrit: ifrit() });
    await deploy('2026-12-02T10:00:00Z', { ifrit: ifrit({ maxHp: 5 }) });

    vi.setSystemTime(new Date('2026-12-15T23:59:59Z'));
    expect(await recentChanges()).toHaveLength(1);
    vi.setSystemTime(new Date('2026-12-16T00:00:00Z'));
    expect(await recentChanges()).toHaveLength(0);
  });

  it('leaves out hidden changes', async () => {
    const { deploy, recentChanges, hideAll } = setup();
    await deploy('2026-12-20T10:00:00Z', { ifrit: ifrit() });
    await deploy('2026-12-21T10:00:00Z', { ifrit: ifrit({ maxHp: 5 }) });
    hideAll();

    expect(await recentChanges()).toEqual([]);
  });
});
