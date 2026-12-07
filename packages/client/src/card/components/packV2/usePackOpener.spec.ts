import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ref, watch } from 'vue';
import { RARITIES, type Rarity } from '@game/engine/src/card/card.enums';
import type { CardBlueprint } from '@game/engine/src/card/card-blueprint';
import {
  CLEAR_DURATION,
  DEAL_DURATION,
  REROLL_DISSOLVE_DURATION,
  REROLL_REVEAL_DELAY,
  REVEAL_ALL_BEAT,
  REVEAL_ALL_HURRIED_BEAT,
  REVEAL_ALL_RIPPLE,
  SETTLE_DELAY,
  usePackOpener
} from './usePackOpener';
import { revealTiming } from './revealLadder';
import type {
  OpenedBoosterPack,
  OpenerStage,
  BoosterPackSource,
  UnopenedBoosterPack
} from './packOpener.types';
import type { BoosterPackCardEntry } from '@/card/composables/useBoosterPackApi';

const deferred = <T>() => {
  let resolve!: (value: T) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
};

const card = (rarity: Rarity, isFoil = false): BoosterPackCardEntry => ({
  blueprint: { id: `${rarity}-card`, rarity } as CardBlueprint,
  isFoil
});

const pack = (id: string): UnopenedBoosterPack => ({
  id,
  type: 'CORE_STANDARD',
  icon: 'core'
});

const setup = ({ reducedMotion = false } = {}) => {
  const requests = new Map<
    string,
    ReturnType<typeof deferred<OpenedBoosterPack>>
  >();
  const rerolls: Array<ReturnType<typeof deferred<BoosterPackCardEntry>>> = [];
  const source: BoosterPackSource = {
    packs: ref([pack('a'), pack('b')]),
    open: vi.fn((packId: string) => {
      const request = deferred<OpenedBoosterPack>();
      requests.set(packId, request);
      return request.promise;
    }),
    reroll: vi.fn(() => {
      const request = deferred<BoosterPackCardEntry>();
      rerolls.push(request);
      return request.promise;
    })
  };
  const stage: OpenerStage = {
    startCharge: vi.fn(),
    setChargeRarity: vi.fn(),
    tear: vi.fn(),
    reseal: vi.fn(() => Promise.resolve()),
    anticipateReveal: vi.fn(),
    revealCard: vi.fn()
  };
  const onOpenError = vi.fn();
  const onRerollError = vi.fn();
  const opener = usePackOpener({
    source,
    stage,
    onOpenError,
    onRerollError,
    isReducedMotion: () => reducedMotion
  });

  const respond = async (packId: string, cards: BoosterPackCardEntry[]) => {
    requests.get(packId)!.resolve({ packId, cards });
    await vi.advanceTimersByTimeAsync(0);
  };
  const fail = async (packId: string) => {
    requests.get(packId)!.reject(new Error('nope'));
    await vi.advanceTimersByTimeAsync(0);
  };

  const respondReroll = async (entry: BoosterPackCardEntry) => {
    rerolls.at(-1)!.resolve(entry);
    await vi.advanceTimersByTimeAsync(REROLL_DISSOLVE_DURATION);
  };
  const failReroll = async () => {
    rerolls.at(-1)!.reject(new Error('no reroll'));
    await vi.advanceTimersByTimeAsync(REROLL_DISSOLVE_DURATION);
  };

  return {
    source,
    stage,
    opener,
    onOpenError,
    onRerollError,
    respond,
    fail,
    respondReroll,
    failReroll
  };
};

const EIGHT_COMMONS = Array.from({ length: 8 }, () => card(RARITIES.COMMON));

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

describe('usePackOpener', () => {
  it('opens the dropped pack and starts charging it on the altar', () => {
    const { source, stage, opener } = setup();

    opener.drop(pack('a'));

    expect(source.open).toHaveBeenCalledWith('a');
    expect(stage.startCharge).toHaveBeenCalledWith(pack('a'));
    expect(opener.phase.value).toBe('charging');
    expect(opener.chargeRarity.value).toBeNull();
  });

  it('switches the build-up to the best rarity when the pack opens', async () => {
    const { stage, opener, respond } = setup();
    opener.drop(pack('a'));
    await vi.advanceTimersByTimeAsync(1000);

    await respond('a', [card(RARITIES.RARE), card(RARITIES.EPIC)]);

    expect(opener.chargeRarity.value).toBe(RARITIES.EPIC);
    expect(stage.setChargeRarity).toHaveBeenCalledWith(RARITIES.EPIC, 2500);
  });

  it('tears the pack after the build-up and deals the cards face-down', async () => {
    const { stage, opener, respond } = setup();
    opener.drop(pack('a'));
    await respond('a', EIGHT_COMMONS);

    await vi.advanceTimersByTimeAsync(2499);
    expect(stage.tear).not.toHaveBeenCalled();
    expect(opener.cards.value).toEqual([]);

    await vi.advanceTimersByTimeAsync(1);
    expect(stage.tear).toHaveBeenCalled();
    expect(opener.phase.value).toBe('dealing');
    expect(opener.cards.value).toHaveLength(8);
    expect(opener.cards.value.every(c => !c.isFlipped)).toBe(true);

    await vi.advanceTimersByTimeAsync(DEAL_DURATION);
    expect(opener.phase.value).toBe('arc');
  });

  it('tears as soon as a slow response arrives', async () => {
    const { stage, opener, respond } = setup();
    opener.drop(pack('a'));
    await vi.advanceTimersByTimeAsync(6000);

    await respond('a', EIGHT_COMMONS);

    expect(stage.setChargeRarity).toHaveBeenCalledWith(RARITIES.COMMON, 0);
    expect(stage.tear).toHaveBeenCalled();
  });

  it('skips straight to the face-down cards when tapped during the build-up', async () => {
    const { stage, opener, respond } = setup();
    opener.drop(pack('a'));
    await respond('a', EIGHT_COMMONS);

    opener.skip();
    await vi.advanceTimersByTimeAsync(0);

    expect(stage.tear).toHaveBeenCalled();
    expect(opener.phase.value).toBe('arc');
    expect(opener.cards.value).toHaveLength(8);
  });

  it('skips as soon as the pack opens when tapped before the response', async () => {
    const { opener, respond } = setup();
    opener.drop(pack('a'));
    opener.skip();

    await respond('a', EIGHT_COMMONS);

    expect(opener.phase.value).toBe('arc');
  });

  it('skips the rest of the deal when tapped while the cards fly', async () => {
    const { opener, respond } = setup();
    opener.drop(pack('a'));
    await respond('a', EIGHT_COMMONS);
    await vi.advanceTimersByTimeAsync(2500);
    expect(opener.phase.value).toBe('dealing');

    opener.skip();
    await vi.advanceTimersByTimeAsync(0);

    expect(opener.phase.value).toBe('arc');
  });

  it('hides the pack being opened from the stack', async () => {
    const { opener, respond } = setup();
    expect(opener.stackPacks.value.map(p => p.id)).toEqual(['a', 'b']);

    opener.drop(pack('a'));

    expect(opener.stackPacks.value.map(p => p.id)).toEqual(['b']);
    await respond('a', EIGHT_COMMONS);
  });

  it('reseals the pack and returns it to the stack when it cannot be opened', async () => {
    const { stage, opener, onOpenError, fail } = setup();
    opener.drop(pack('a'));

    await fail('a');

    expect(stage.reseal).toHaveBeenCalled();
    expect(stage.tear).not.toHaveBeenCalled();
    expect(onOpenError).toHaveBeenCalledWith(new Error('nope'));
    expect(opener.phase.value).toBe('idle');
    expect(opener.stackPacks.value.map(p => p.id)).toEqual(['a', 'b']);
  });

  const openToArc = async (
    packId = 'a',
    cards = EIGHT_COMMONS,
    options: Parameters<typeof setup>[0] = {}
  ) => {
    const ctx = setup(options);
    ctx.opener.drop(pack(packId));
    await ctx.respond(packId, cards);
    ctx.opener.skip();
    await vi.advanceTimersByTimeAsync(0);
    return ctx;
  };

  it('flips a face-down card', async () => {
    const { opener } = await openToArc();

    opener.flip(2);

    expect(opener.cards.value[2].isFlipped).toBe(true);
    expect(opener.cards.value.filter(c => c.isFlipped)).toHaveLength(1);
  });

  describe('reveal ladder', () => {
    it('makes an epic card tremble a beat before it flips', async () => {
      const { stage, opener } = await openToArc('a', [
        card(RARITIES.COMMON),
        card(RARITIES.EPIC, true)
      ]);
      const { anticipationMs } = revealTiming(RARITIES.EPIC);
      expect(anticipationMs).toBeGreaterThan(0);

      opener.flip(1);
      expect(opener.cards.value[1]).toMatchObject({
        isAnticipating: true,
        isFlipped: false
      });
      expect(stage.anticipateReveal).toHaveBeenCalledWith(1, {
        rarity: RARITIES.EPIC,
        isFoil: true
      });

      await vi.advanceTimersByTimeAsync(anticipationMs);
      expect(opener.cards.value[1]).toMatchObject({
        isAnticipating: false,
        isFlipped: true
      });
      expect(stage.revealCard).toHaveBeenCalledWith(1, {
        rarity: RARITIES.EPIC,
        isFoil: true
      });
    });

    it('flips an epic card at once with reduced motion', async () => {
      const { stage, opener } = await openToArc('a', [card(RARITIES.EPIC)], {
        reducedMotion: true
      });

      opener.flip(0);

      expect(opener.cards.value[0].isFlipped).toBe(true);
      expect(stage.anticipateReveal).not.toHaveBeenCalled();
    });

    it('lets the last reveal play out before settling into the grid', async () => {
      const { opener } = await openToArc('a', [
        card(RARITIES.LEGENDARY),
        card(RARITIES.COMMON)
      ]);
      opener.flip(1);
      opener.flip(0);
      await vi.advanceTimersByTimeAsync(
        revealTiming(RARITIES.LEGENDARY).anticipationMs
      );

      await vi.advanceTimersByTimeAsync(SETTLE_DELAY);
      expect(opener.phase.value).toBe('arc');
      await vi.advanceTimersByTimeAsync(
        revealTiming(RARITIES.LEGENDARY).lingerMs - SETTLE_DELAY
      );
      expect(opener.phase.value).toBe('grid');
    });

    it('does not flip a card whose pack was cleared during its anticipation', async () => {
      const { stage, opener } = await openToArc('a', [
        card(RARITIES.LEGENDARY),
        card(RARITIES.COMMON)
      ]);
      opener.flip(0);

      opener.drop(pack('b'));
      await vi.advanceTimersByTimeAsync(
        revealTiming(RARITIES.LEGENDARY).anticipationMs
      );

      expect(stage.revealCard).not.toHaveBeenCalled();
    });
  });

  it('does not flip cards while they are still flying', async () => {
    const { opener, respond } = setup();
    opener.drop(pack('a'));
    await respond('a', EIGHT_COMMONS);
    await vi.advanceTimersByTimeAsync(2500);

    opener.flip(0);

    expect(opener.cards.value[0].isFlipped).toBe(false);
  });

  it('settles the cards into the grid once every card is revealed', async () => {
    const { opener } = await openToArc();

    opener.cards.value.forEach((_, index) => opener.flip(index));
    expect(opener.phase.value).toBe('arc');

    await vi.advanceTimersByTimeAsync(SETTLE_DELAY);
    expect(opener.phase.value).toBe('grid');
  });

  it('only lets a pack be picked up when nothing is opening', async () => {
    const { opener, respond } = setup();
    expect(opener.canPickUp.value).toBe(true);

    opener.drop(pack('a'));
    expect(opener.canPickUp.value).toBe(false);
    opener.drop(pack('b'));
    expect(opener.stackPacks.value.map(p => p.id)).toEqual(['b']);

    await respond('a', EIGHT_COMMONS);
    await vi.advanceTimersByTimeAsync(2500);
    expect(opener.canPickUp.value).toBe(false);

    await vi.advanceTimersByTimeAsync(DEAL_DURATION);
    expect(opener.canPickUp.value).toBe(true);
  });

  it('sucks the current cards into the altar before charging the next pack', async () => {
    const { source, stage, opener } = await openToArc();
    vi.mocked(stage.startCharge).mockClear();

    opener.drop(pack('b'));

    expect(source.open).toHaveBeenCalledWith('b');
    // the pack snaps onto the altar at once, while the cards are sucked in
    expect(stage.startCharge).toHaveBeenCalledWith(pack('b'));
    expect(opener.phase.value).toBe('clearing');
    expect(opener.cards.value).toHaveLength(8);

    await vi.advanceTimersByTimeAsync(CLEAR_DURATION);
    expect(opener.cards.value).toEqual([]);
    expect(opener.phase.value).toBe('charging');
  });

  it('sucks the current cards into the altar as soon as the next pack is picked up', async () => {
    const { source, opener } = await openToArc();

    opener.pickUp();

    expect(opener.phase.value).toBe('clearing');
    expect(opener.canPickUp.value).toBe(true);
    expect(source.open).not.toHaveBeenCalledWith('b');

    await vi.advanceTimersByTimeAsync(CLEAR_DURATION);
    expect(opener.cards.value).toEqual([]);
    expect(opener.phase.value).toBe('idle');
  });

  it('charges a pack dropped while the cards are still being sucked in once they are gone', async () => {
    const { stage, opener } = await openToArc();
    vi.mocked(stage.startCharge).mockClear();

    opener.pickUp();
    await vi.advanceTimersByTimeAsync(CLEAR_DURATION / 2);
    opener.drop(pack('b'));

    expect(stage.startCharge).toHaveBeenCalledWith(pack('b'));
    expect(opener.phase.value).toBe('clearing');

    await vi.advanceTimersByTimeAsync(CLEAR_DURATION / 2);
    expect(opener.cards.value).toEqual([]);
    expect(opener.phase.value).toBe('charging');
  });

  it('opens a pack dropped after the cards were cleared by picking it up', async () => {
    const { opener, respond } = await openToArc();

    opener.pickUp();
    await vi.advanceTimersByTimeAsync(CLEAR_DURATION);
    opener.drop(pack('b'));
    expect(opener.phase.value).toBe('charging');

    await respond('b', [card(RARITIES.LEGENDARY)]);
    await vi.advanceTimersByTimeAsync(4000 + DEAL_DURATION);
    expect(opener.phase.value).toBe('arc');
  });

  it('keeps the cards while a reroll waits on the server when a pack is picked up', async () => {
    const { opener } = await openToGrid();
    opener.reroll(0);

    opener.pickUp();

    expect(opener.phase.value).toBe('grid');
    expect(opener.cards.value).toHaveLength(8);
  });

  it('reseals the next pack when it fails to open while the cards are sucked in', async () => {
    const { stage, opener, onOpenError, fail } = await openToArc();

    opener.drop(pack('b'));
    await fail('b');
    await vi.advanceTimersByTimeAsync(CLEAR_DURATION);

    expect(onOpenError).toHaveBeenCalledWith(new Error('nope'));
    expect(stage.reseal).toHaveBeenCalled();
    expect(opener.phase.value).toBe('idle');
    expect(opener.cards.value).toEqual([]);
  });

  it('opens the next pack normally after clearing', async () => {
    const { opener, respond } = await openToArc();

    opener.drop(pack('b'));
    await respond('b', [card(RARITIES.LEGENDARY)]);
    await vi.advanceTimersByTimeAsync(CLEAR_DURATION + 4000 + DEAL_DURATION);

    expect(opener.phase.value).toBe('arc');
    expect(opener.cards.value.map(c => c.blueprint.rarity)).toEqual([
      RARITIES.LEGENDARY
    ]);
  });

  it('does not settle the old cards into the grid once the next pack is dropped', async () => {
    const { opener } = await openToArc();
    opener.cards.value.forEach((_, index) => opener.flip(index));

    opener.drop(pack('b'));
    await vi.advanceTimersByTimeAsync(SETTLE_DELAY);

    expect(opener.phase.value).not.toBe('grid');
  });

  const openToGrid = async (cards = EIGHT_COMMONS) => {
    const ctx = await openToArc('a', cards);
    ctx.opener.cards.value.forEach((_, index) => ctx.opener.flip(index));
    await vi.advanceTimersByTimeAsync(SETTLE_DELAY);
    return ctx;
  };

  describe('reroll', () => {
    it('replaces the rerolled card with a face-down card from the server', async () => {
      const { source, opener, respondReroll } = await openToGrid();

      opener.reroll(3);
      expect(source.reroll).toHaveBeenCalledWith('a', 3);
      await respondReroll(card(RARITIES.EPIC, true));

      expect(opener.cards.value[3]).toMatchObject({
        blueprint: { rarity: RARITIES.EPIC },
        isFoil: true,
        isFlipped: false,
        rerolledFrom: RARITIES.COMMON
      });
      expect(opener.phase.value).toBe('grid');
    });

    it('reveals the new card on its own after a beat face-down', async () => {
      const { opener, respondReroll } = await openToGrid();
      opener.reroll(3);
      await respondReroll(card(RARITIES.RARE));

      await vi.advanceTimersByTimeAsync(REROLL_REVEAL_DELAY - 1);
      expect(opener.cards.value[3].isFlipped).toBe(false);
      await vi.advanceTimersByTimeAsync(1);
      expect(opener.cards.value[3].isFlipped).toBe(true);
    });

    it('reveals a rerolled card with the upgrade flourish when its rarity went up', async () => {
      const { stage, opener, respondReroll } = await openToGrid();
      opener.reroll(3);
      await respondReroll(card(RARITIES.RARE, true));
      await vi.advanceTimersByTimeAsync(REROLL_REVEAL_DELAY);

      expect(stage.revealCard).toHaveBeenLastCalledWith(3, {
        rarity: RARITIES.RARE,
        isFoil: true,
        upgradedFrom: RARITIES.COMMON
      });
    });

    it('reveals a rerolled card of the same rarity without the upgrade flourish', async () => {
      const { stage, opener, respondReroll } = await openToGrid();
      opener.reroll(3);
      await respondReroll(card(RARITIES.COMMON));
      await vi.advanceTimersByTimeAsync(REROLL_REVEAL_DELAY);

      expect(stage.revealCard).toHaveBeenLastCalledWith(3, {
        rarity: RARITIES.COMMON,
        isFoil: false
      });
    });

    it('does not reveal a card of the next pack in place of the rerolled one', async () => {
      const { opener, respond, respondReroll } = await openToGrid();
      opener.reroll(3);
      await respondReroll(card(RARITIES.EPIC));

      opener.drop(pack('b'));
      await vi.advanceTimersByTimeAsync(CLEAR_DURATION);
      opener.skip();
      await respond('b', EIGHT_COMMONS);
      expect(opener.phase.value).toBe('arc');
      await vi.advanceTimersByTimeAsync(REROLL_REVEAL_DELAY);

      expect(opener.cards.value.every(c => !c.isFlipped)).toBe(true);
    });

    it('offers a single reroll per pack, once the cards are in the grid', async () => {
      const ctx = await openToArc();
      expect(ctx.opener.canReroll.value).toBe(false);
      ctx.opener.reroll(0);
      expect(ctx.source.reroll).not.toHaveBeenCalled();

      ctx.opener.cards.value.forEach((_, index) => ctx.opener.flip(index));
      await vi.advanceTimersByTimeAsync(SETTLE_DELAY);
      expect(ctx.opener.canReroll.value).toBe(true);

      ctx.opener.reroll(0);
      expect(ctx.opener.canReroll.value).toBe(false);
      await ctx.respondReroll(card(RARITIES.RARE));
      ctx.opener.reroll(1);

      expect(ctx.source.reroll).toHaveBeenCalledTimes(1);
      expect(ctx.opener.canReroll.value).toBe(false);
    });

    it('gives the reroll back and keeps the card when the reroll fails', async () => {
      const { opener, onRerollError, failReroll } = await openToGrid();
      const before = opener.cards.value[2];

      opener.reroll(2);
      expect(opener.rerollingIndex.value).toBe(2);
      await failReroll();

      expect(onRerollError).toHaveBeenCalledWith(new Error('no reroll'));
      expect(opener.cards.value[2]).toEqual(before);
      expect(opener.rerollingIndex.value).toBeNull();
      expect(opener.canReroll.value).toBe(true);
    });

    it('blocks the next pack while a reroll waits on the server', async () => {
      const { source, opener, respondReroll } = await openToGrid();

      opener.reroll(0);
      expect(opener.canPickUp.value).toBe(false);
      opener.drop(pack('b'));
      expect(source.open).not.toHaveBeenCalledWith('b');
      expect(opener.phase.value).toBe('grid');

      await respondReroll(card(RARITIES.RARE));
      expect(opener.canPickUp.value).toBe(true);
    });

    it('lets the new card be flipped in the grid', async () => {
      const { opener, respondReroll } = await openToGrid();
      opener.reroll(5);
      await respondReroll(card(RARITIES.LEGENDARY));

      opener.flip(5);
      await vi.advanceTimersByTimeAsync(
        revealTiming(RARITIES.LEGENDARY).anticipationMs
      );

      expect(opener.cards.value[5].isFlipped).toBe(true);
      await vi.advanceTimersByTimeAsync(SETTLE_DELAY);
      expect(opener.phase.value).toBe('grid');
    });
  });

  describe('reveal all', () => {
    const MIXED = [
      card(RARITIES.EPIC),
      card(RARITIES.COMMON),
      card(RARITIES.LEGENDARY),
      card(RARITIES.RARE),
      card(RARITIES.COMMON),
      card(RARITIES.RARE),
      card(RARITIES.COMMON),
      card(RARITIES.COMMON)
    ];

    /** Records the slots in the order they flip. */
    const recordFlips = (opener: ReturnType<typeof usePackOpener>) => {
      const order: number[] = [];
      watch(
        () => opener.cards.value.map(c => c.isFlipped),
        (next, previous) => {
          next.forEach((isFlipped, index) => {
            if (isFlipped && !previous[index]) order.push(index);
          });
        },
        { flush: 'sync' }
      );
      return order;
    };

    it('flips the commons in a quick ripple, then the rest one by one by ascending rarity', async () => {
      const { opener } = await openToArc('a', MIXED);
      const order = recordFlips(opener);

      opener.revealAll();
      await vi.advanceTimersByTimeAsync(REVEAL_ALL_RIPPLE * 3);
      expect(order).toEqual([1, 4, 6, 7]);

      await vi.advanceTimersByTimeAsync(REVEAL_ALL_BEAT);
      expect(order).toEqual([1, 4, 6, 7, 3]);
      await vi.advanceTimersByTimeAsync(REVEAL_ALL_BEAT);
      expect(order).toEqual([1, 4, 6, 7, 3, 5]);
      // the epic and the legendary each keep their beat, then their anticipation
      await vi.advanceTimersByTimeAsync(
        REVEAL_ALL_BEAT + revealTiming(RARITIES.EPIC).anticipationMs
      );
      expect(order).toEqual([1, 4, 6, 7, 3, 5, 0]);
      await vi.advanceTimersByTimeAsync(
        REVEAL_ALL_BEAT + revealTiming(RARITIES.LEGENDARY).anticipationMs - 1
      );
      expect(order).toEqual([1, 4, 6, 7, 3, 5, 0]);
      await vi.advanceTimersByTimeAsync(1);
      expect(order).toEqual([1, 4, 6, 7, 3, 5, 0, 2]);
    });

    it('speeds up when tapped, but each rare-or-better card keeps a short beat', async () => {
      const { opener } = await openToArc('a', MIXED);
      const order = recordFlips(opener);

      opener.revealAll();
      opener.skip();
      await vi.advanceTimersByTimeAsync(0);
      expect(order).toEqual([1, 4, 6, 7]);

      await vi.advanceTimersByTimeAsync(REVEAL_ALL_HURRIED_BEAT);
      expect(order).toEqual([1, 4, 6, 7, 3]);
      await vi.advanceTimersByTimeAsync(REVEAL_ALL_HURRIED_BEAT * 3);
      expect(order).toEqual([1, 4, 6, 7, 3, 5, 0, 2]);
    });

    it('shortens the beat already running when tapped', async () => {
      const { opener } = await openToArc('a', MIXED);
      const order = recordFlips(opener);
      opener.revealAll();
      await vi.advanceTimersByTimeAsync(REVEAL_ALL_RIPPLE * 3 + 100);

      opener.skip();
      await vi.advanceTimersByTimeAsync(REVEAL_ALL_HURRIED_BEAT);

      expect(order).toEqual([1, 4, 6, 7, 3]);
    });

    it('stops when the next pack is dropped', async () => {
      const { opener } = await openToArc('a', MIXED);
      opener.revealAll();
      await vi.advanceTimersByTimeAsync(REVEAL_ALL_RIPPLE * 3);

      opener.drop(pack('b'));
      await vi.advanceTimersByTimeAsync(REVEAL_ALL_BEAT * 4);

      expect(opener.cards.value.filter(c => c.isFlipped)).toHaveLength(0);
      expect(opener.isRevealingAll.value).toBe(false);
    });
  });

  describe('playground replays', () => {
    it('turns a revealed card face-down again so its reveal can be replayed', async () => {
      const { opener } = await openToGrid();

      opener.replay.turnFaceDown(4);
      expect(opener.cards.value[4].isFlipped).toBe(false);
      expect(opener.phase.value).toBe('grid');

      opener.flip(4);
      expect(opener.cards.value[4].isFlipped).toBe(true);
    });

    it('gives the reroll back so it can be replayed', async () => {
      const { source, opener, respondReroll } = await openToGrid();
      opener.reroll(0);
      await respondReroll(card(RARITIES.RARE));

      opener.replay.giveRerollBack();
      opener.reroll(0);

      expect(source.reroll).toHaveBeenCalledTimes(2);
    });

    it('sends every card back face-down into the arc so reveal all can be replayed', async () => {
      const { opener } = await openToGrid();

      opener.replay.turnAllFaceDown();

      expect(opener.phase.value).toBe('arc');
      expect(opener.cards.value.every(c => !c.isFlipped)).toBe(true);
      expect(opener.canRevealAll.value).toBe(true);
    });
  });
});
