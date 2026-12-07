import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { reactive } from 'vue';
import { RARITIES, type Rarity } from '@game/engine/src/card/card.enums';
import type { CardBlueprint } from '@game/engine/src/card/card-blueprint';
import { createFakePackSource, type FakePackConfig } from './fakePackSource';

const blueprint = (id: string, rarity: Rarity) =>
  ({ id, rarity }) as CardBlueprint;

const POOL = [
  blueprint('goblin', RARITIES.COMMON),
  blueprint('knight', RARITIES.RARE),
  blueprint('lich', RARITIES.EPIC),
  blueprint('dragon', RARITIES.LEGENDARY),
  blueprint('phoenix', RARITIES.LEGENDARY)
];

const setup = (overrides: Partial<FakePackConfig> = {}) => {
  const config = reactive<FakePackConfig>({
    slots: [
      { rarity: RARITIES.COMMON, isFoil: false },
      { rarity: RARITIES.LEGENDARY, blueprintId: 'phoenix', isFoil: true }
    ],
    reroll: { rarity: RARITIES.EPIC, isFoil: true },
    openDelayMs: 500,
    openFails: false,
    rerollDelayMs: 300,
    rerollFails: false,
    ...overrides
  });
  const source = createFakePackSource(config, { pool: POOL, stackSize: 2 });
  return { config, source };
};

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

describe('createFakePackSource', () => {
  it('opens a pack holding the chosen cards after the chosen delay', async () => {
    const { source } = setup();
    const opened = vi.fn();
    const packId = source.packs.value![0].id;

    source.open(packId).then(opened);
    await vi.advanceTimersByTimeAsync(499);
    expect(opened).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);

    expect(opened).toHaveBeenCalledWith({
      packId,
      cards: [
        { blueprint: POOL[0], isFoil: false },
        { blueprint: POOL[4], isFoil: true }
      ]
    });
  });

  it('keeps a full stack: the opened pack leaves it and a fresh one takes its place', async () => {
    const { source } = setup();
    const [first, second] = source.packs.value!;
    expect(source.packs.value).toHaveLength(2);

    const request = source.open(first.id);
    await vi.advanceTimersByTimeAsync(500);
    await request;

    const ids = source.packs.value!.map(p => p.id);
    expect(ids).toHaveLength(2);
    expect(ids).not.toContain(first.id);
    expect(ids[0]).toBe(second.id);
  });

  it('fails to open after the chosen delay and leaves the pack in the stack', async () => {
    const { source } = setup({ openFails: true });
    const ids = source.packs.value!.map(p => p.id);

    const request = source.open(ids[0]);
    const failed = vi.fn();
    request.catch(failed);
    await vi.advanceTimersByTimeAsync(500);

    expect(failed).toHaveBeenCalledWith(expect.any(Error));
    expect(source.packs.value!.map(p => p.id)).toEqual(ids);
  });

  it('reads the choices when the pack opens, so they can change between openings', async () => {
    const { config, source } = setup();
    config.slots = [{ rarity: RARITIES.EPIC, isFoil: true }];

    const request = source.open(source.packs.value![0].id);
    await vi.advanceTimersByTimeAsync(500);

    expect((await request).cards).toEqual([
      { blueprint: POOL[2], isFoil: true }
    ]);
  });

  it('rerolls into the chosen card after the chosen delay', async () => {
    const { config, source } = setup();
    config.reroll = {
      rarity: RARITIES.LEGENDARY,
      blueprintId: 'dragon',
      isFoil: false
    };
    const rerolled = vi.fn();

    source.reroll('fake-pack-1', 3).then(rerolled);
    await vi.advanceTimersByTimeAsync(299);
    expect(rerolled).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);

    expect(rerolled).toHaveBeenCalledWith({
      blueprint: POOL[3],
      isFoil: false
    });
  });

  it('fails to reroll after the chosen delay', async () => {
    const { source } = setup({ rerollFails: true });
    const failed = vi.fn();

    source.reroll('fake-pack-1', 0).catch(failed);
    await vi.advanceTimersByTimeAsync(300);

    expect(failed).toHaveBeenCalledWith(expect.any(Error));
  });
});
