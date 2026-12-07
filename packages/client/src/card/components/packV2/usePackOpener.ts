import { computed, ref } from 'vue';
import { RARITIES, type Rarity } from '@game/engine/src/card/card.enums';
import type {
  OpenedBoosterPack,
  OpenerStage,
  BoosterPackSource,
  UnopenedBoosterPack
} from './packOpener.types';
import type { BoosterPackCardEntry } from '@/card/composables/useBoosterPackApi';
import { bestRarity, buildUpDuration, rarityRank } from './packRarity';
import { isRarityUpgrade, revealTiming, type CardReveal } from './revealLadder';

/**
 * - idle: nothing on the altar
 * - clearing: the previous cards are being sucked into the altar
 * - charging: the pack levitates on the altar and builds up
 * - dealing: the pack tore and the cards fly into the arc
 * - arc: the face-down cards wait to be flipped
 * - grid: every card is revealed and settled into the grid
 */
export type OpenerPhase =
  | 'idle'
  | 'clearing'
  | 'charging'
  | 'dealing'
  | 'arc'
  | 'grid';

export type OpenerCard = BoosterPackCardEntry & {
  isFlipped: boolean;
  /** The card is in the beat before its flip (epic and legendary). */
  isAnticipating: boolean;
  /** The rarity of the card this one replaced, when it came from a reroll. */
  rerolledFrom?: Rarity;
};

/** How long the cards take to fly from the torn pack into the arc. */
export const DEAL_DURATION = 1200;
/**
 * The beat between the last flip and the cards settling into the grid, so the last reveal can land.
 * A rarer last card lingers longer: see `revealTiming`.
 */
export const SETTLE_DELAY = revealTiming(RARITIES.COMMON).lingerMs;
/** How long the previous cards take to be sucked into the altar. */
export const CLEAR_DURATION = 700;
/** The shortest time the rerolled card takes to dissolve, even when the server answers sooner. */
export const REROLL_DISSOLVE_DURATION = 600;
/** How long the new card shows its rarity leak face-down before it flips on its own. */
export const REROLL_REVEAL_DELAY = 800;
/** The gap between two commons in the reveal-all ripple. */
export const REVEAL_ALL_RIPPLE = 90;
/** The beat before each rare-or-better card in a reveal all. */
export const REVEAL_ALL_BEAT = 900;
/** The beat a rare-or-better card keeps once a reveal all is hurried. */
export const REVEAL_ALL_HURRIED_BEAT = 300;

/** The face-down cards not yet flipping, in reveal-all order: commons first, then by ascending rarity, the best card last. */
const revealAllOrder = (cards: OpenerCard[]) =>
  cards
    .map((card, index) => ({ card, index }))
    .filter(({ card }) => !card.isFlipped && !card.isAnticipating)
    .sort(
      (a, b) =>
        rarityRank(a.card.blueprint.rarity) -
          rarityRank(b.card.blueprint.rarity) || a.index - b.index
    )
    .map(({ index }) => index);

export type UsePackOpenerOptions = {
  source: BoosterPackSource;
  stage: OpenerStage;
  onOpenError: (error: unknown) => void;
  onRerollError: (error: unknown) => void;
  isReducedMotion?: () => boolean;
};

const wait = (ms: number) =>
  new Promise<void>(resolve => setTimeout(resolve, ms));

export const usePackOpener = ({
  source,
  stage,
  onOpenError,
  onRerollError,
  isReducedMotion = () => false
}: UsePackOpenerOptions) => {
  const phase = ref<OpenerPhase>('idle');
  const chargeRarity = ref<Rarity | null>(null);
  const cards = ref<OpenerCard[]>([]);
  const openedPackId = ref<string | null>(null);
  /** The pack type of the latest pack opened: the cards on the table came from it. */
  const openedPackType = ref<string | null>(null);
  const isRerollUsed = ref(false);
  /** The slot whose card is dissolving while its reroll request waits on the server. */
  const rerollingIndex = ref<number | null>(null);

  // Packs that left the stack: kept hidden after a successful open until the source drops them.
  const hiddenPackIds = ref(new Set<string>());
  const stackPacks = computed(() =>
    (source.packs.value ?? []).filter(p => !hiddenPackIds.value.has(p.id))
  );

  const isShowingCards = computed(
    () => phase.value === 'arc' || phase.value === 'grid'
  );
  /** Whether a tap would skip the rest of the opening. */
  const isSkippable = computed(
    () => phase.value === 'charging' || phase.value === 'dealing'
  );
  /** The cards are being cleared for a pack that was picked up and not dropped yet. */
  const isClearingForPickUp = ref(false);
  // clearing the cards for the next pack waits for a pending reroll
  const canPickUp = computed(
    () =>
      phase.value === 'idle' ||
      isClearingForPickUp.value ||
      (isShowingCards.value && rerollingIndex.value === null)
  );

  // A tap skips the rest of the current opening, even before the server answers.
  let isSkipRequested = false;
  let resolveSkip: (() => void) | null = null;
  const waitUnlessSkipped = (ms: number) => {
    if (isSkipRequested) return Promise.resolve();
    return new Promise<void>(resolve => {
      const timeout = setTimeout(done, ms);
      function done() {
        clearTimeout(timeout);
        resolveSkip = null;
        resolve();
      }
      resolveSkip = done;
    });
  };

  const skip = () => {
    if (isRevealingAll.value) {
      isRevealAllHurried = true;
      hurryBeat?.();
      hurryAnticipations.forEach(hurry => hurry());
      return;
    }
    if (!isSkippable.value) return;
    isSkipRequested = true;
    resolveSkip?.();
  };

  let settleTimeout: ReturnType<typeof setTimeout> | undefined;
  /** Ends the anticipations running, when a reveal all is hurried. */
  const hurryAnticipations = new Set<() => void>();

  let clearing: Promise<void> | null = null;
  /** Sucks the cards on show into the altar, or joins the clearing already running. */
  const clearCards = () => {
    clearing ??= (async () => {
      phase.value = 'clearing';
      await wait(CLEAR_DURATION);
      cards.value = [];
      clearing = null;
    })();
    return clearing;
  };

  /** A pack was picked up from the stack: the cards on show make way for it at once. */
  const pickUp = async () => {
    if (!isShowingCards.value || rerollingIndex.value !== null) return;
    clearTimeout(settleTimeout);
    isClearingForPickUp.value = true;
    await clearCards();
    // dropped on the altar meanwhile: the opening goes on from there
    if (!isClearingForPickUp.value) return;
    isClearingForPickUp.value = false;
    phase.value = 'idle';
  };

  const charge = async (
    pack: UnopenedBoosterPack,
    request: Promise<OpenedBoosterPack>
  ) => {
    phase.value = 'charging';
    const chargeStartedAt = Date.now();

    let opened: OpenedBoosterPack;
    try {
      opened = await request;
    } catch (error) {
      onOpenError(error);
      await stage.reseal();
      hiddenPackIds.value.delete(pack.id);
      phase.value = 'idle';
      return null;
    }

    const best = bestRarity(opened.cards.map(c => c.blueprint.rarity));
    const duration = buildUpDuration(best, {
      reducedMotion: isReducedMotion()
    });
    const remaining = Math.max(0, duration - (Date.now() - chargeStartedAt));
    chargeRarity.value = best;
    stage.setChargeRarity(best, remaining);
    await waitUnlessSkipped(remaining);

    return opened;
  };

  const deal = async (opened: OpenedBoosterPack) => {
    stage.tear();
    openedPackId.value = opened.packId;
    isRerollUsed.value = false;
    cards.value = opened.cards.map(c => ({
      ...c,
      isFlipped: false,
      isAnticipating: false
    }));
    phase.value = 'dealing';
    await waitUnlessSkipped(DEAL_DURATION);
    phase.value = 'arc';
  };

  /** Opens a pack dropped on the altar. */
  const drop = async (pack: UnopenedBoosterPack) => {
    if (!canPickUp.value) return;
    isClearingForPickUp.value = false;
    hiddenPackIds.value.add(pack.id);
    isSkipRequested = false;
    chargeRarity.value = null;
    // The request starts at once: the clearing and the build-up hide its latency.
    const request = source.open(pack.id);
    // it is awaited only after the clearing: keep an early failure from going unhandled meanwhile
    request.catch(() => {});
    stage.startCharge(pack);

    clearTimeout(settleTimeout);
    if (clearing || cards.value.length) await clearCards();
    const opened = await charge(pack, request);
    if (opened) {
      openedPackType.value = pack.type;
      await deal(opened);
    }
  };

  const cardReveal = (card: OpenerCard): CardReveal => {
    const reveal: CardReveal = {
      rarity: card.blueprint.rarity,
      isFoil: card.isFoil
    };
    if (isRarityUpgrade(card.rerolledFrom, card.blueprint.rarity)) {
      reveal.upgradedFrom = card.rerolledFrom;
    }
    return reveal;
  };

  /** Flips a face-down card, after the beat its rarity calls for. Resolves once it flipped. */
  const flip = async (index: number) => {
    const card = cards.value[index];
    if (!isShowingCards.value || !card || card.isFlipped || card.isAnticipating)
      return;
    const reveal = cardReveal(card);
    const { anticipationMs, lingerMs } = revealTiming(reveal.rarity, {
      reducedMotion: isReducedMotion()
    });

    if (anticipationMs > 0 && !isRevealAllHurried) {
      card.isAnticipating = true;
      stage.anticipateReveal(index, reveal);
      await new Promise<void>(resolve => {
        const timeout = setTimeout(done, anticipationMs);
        function done() {
          clearTimeout(timeout);
          hurryAnticipations.delete(done);
          resolve();
        }
        hurryAnticipations.add(done);
      });
      card.isAnticipating = false;
      // the next pack may have been dropped meanwhile
      if (cards.value[index] !== card || !isShowingCards.value) return;
    }

    card.isFlipped = true;
    stage.revealCard(index, reveal);

    if (phase.value === 'arc' && cards.value.every(c => c.isFlipped)) {
      settleTimeout = setTimeout(() => {
        phase.value = 'grid';
      }, lingerMs);
    }
  };

  /** Free, once per pack, any slot, once every card is revealed. */
  const canReroll = computed(
    () => phase.value === 'grid' && !isRerollUsed.value
  );

  const isRevealingAll = ref(false);
  const canRevealAll = computed(
    () =>
      phase.value === 'arc' &&
      !isRevealingAll.value &&
      cards.value.some(c => !c.isFlipped)
  );

  // A tap hurries a reveal all: the commons flip at once, the rare-or-better cards keep a short beat.
  let isRevealAllHurried = false;
  let hurryBeat: (() => void) | null = null;
  const revealAllBeat = (isCommon: boolean) => {
    const hurriedMs = isCommon ? 0 : REVEAL_ALL_HURRIED_BEAT;
    if (isRevealAllHurried) return hurriedMs ? wait(hurriedMs) : null;
    return new Promise<void>(resolve => {
      const startedAt = Date.now();
      let timeout = setTimeout(
        done,
        isCommon ? REVEAL_ALL_RIPPLE : REVEAL_ALL_BEAT
      );
      function done() {
        clearTimeout(timeout);
        hurryBeat = null;
        resolve();
      }
      hurryBeat = () => {
        clearTimeout(timeout);
        const elapsed = Date.now() - startedAt;
        timeout = setTimeout(done, Math.max(0, hurriedMs - elapsed));
      };
    });
  };

  const revealAll = async () => {
    if (!canRevealAll.value) return;
    isRevealingAll.value = true;
    isRevealAllHurried = false;
    const revealed = cards.value;
    const isInterrupted = () =>
      phase.value !== 'arc' || cards.value !== revealed;

    let isFirst = true;
    while (!isInterrupted()) {
      const [next] = revealAllOrder(cards.value);
      if (next === undefined) break;
      const beat =
        !isFirst &&
        revealAllBeat(rarityRank(cards.value[next].blueprint.rarity) === 0);
      if (beat) {
        await beat;
        if (isInterrupted()) break;
      }
      isFirst = false;
      // a card may have been flipped by hand during the beat
      const [current] = revealAllOrder(cards.value);
      if (current !== undefined) await flip(current);
    }
    isRevealingAll.value = false;
    isRevealAllHurried = false;
  };

  const reroll = async (index: number) => {
    const packId = openedPackId.value;
    const previous = cards.value[index];
    if (!canReroll.value || !packId || !previous) return;
    isRerollUsed.value = true;
    rerollingIndex.value = index;

    const [result] = await Promise.allSettled([
      source.reroll(packId, index),
      wait(REROLL_DISSOLVE_DURATION)
    ]);
    rerollingIndex.value = null;
    if (result.status === 'rejected') {
      onRerollError(result.reason);
      isRerollUsed.value = false;
      return;
    }
    cards.value[index] = {
      ...result.value,
      isFlipped: false,
      isAnticipating: false,
      rerolledFrom: previous.blueprint.rarity
    };
    const rerolled = cards.value[index];
    await wait(REROLL_REVEAL_DELAY);
    // the next pack may have been dropped meanwhile
    if (cards.value[index] === rerolled) flip(index);
  };

  /** Replays for the dev playground, which plays any part of the opening again on demand. */
  const replay = {
    turnFaceDown(index: number) {
      const card = cards.value[index];
      if (!isShowingCards.value || !card || index === rerollingIndex.value)
        return;
      card.isFlipped = false;
    },
    turnAllFaceDown() {
      if (!isShowingCards.value || rerollingIndex.value !== null) return;
      clearTimeout(settleTimeout);
      cards.value.forEach(card => {
        card.isFlipped = false;
      });
      phase.value = 'arc';
    },
    giveRerollBack() {
      if (rerollingIndex.value === null) isRerollUsed.value = false;
    }
  };

  return {
    phase,
    chargeRarity,
    cards,
    stackPacks,
    openedPackType,
    canPickUp,
    isShowingCards,
    isSkippable,
    canReroll,
    rerollingIndex,
    pickUp,
    drop,
    skip,
    flip,
    canRevealAll,
    isRevealingAll,
    revealAll,
    reroll,
    replay
  };
};

export type PackOpener = ReturnType<typeof usePackOpener>;
