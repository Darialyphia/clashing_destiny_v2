import { computed, ref } from 'vue';
import type { Rarity } from '@game/engine/src/card/card.enums';
import type {
  OpenedBoosterPack,
  OpenerStage,
  BoosterPackSource,
  UnopenedBoosterPack
} from './packOpener.types';
import type { BoosterPackCardEntry } from '@/card/composables/useBoosterPackApi';
import { bestRarity, buildUpDuration } from './packRarity';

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

export type OpenerCard = BoosterPackCardEntry & { isFlipped: boolean };

/** How long the cards take to fly from the torn pack into the arc. */
export const DEAL_DURATION = 1200;
/** The beat between the last flip and the cards settling into the grid, so the last reveal can land. */
export const SETTLE_DELAY = 1500;
/** How long the previous cards take to be sucked into the altar. */
export const CLEAR_DURATION = 700;

export type UsePackOpenerOptions = {
  source: BoosterPackSource;
  stage: OpenerStage;
  onOpenError: (error: unknown) => void;
  isReducedMotion?: () => boolean;
};

const wait = (ms: number) =>
  new Promise<void>(resolve => setTimeout(resolve, ms));

export const usePackOpener = ({
  source,
  stage,
  onOpenError,
  isReducedMotion = () => false
}: UsePackOpenerOptions) => {
  const phase = ref<OpenerPhase>('idle');
  const chargeRarity = ref<Rarity | null>(null);
  const cards = ref<OpenerCard[]>([]);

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
  const canPickUp = computed(
    () => phase.value === 'idle' || isShowingCards.value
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
    if (!isSkippable.value) return;
    isSkipRequested = true;
    resolveSkip?.();
  };

  let settleTimeout: ReturnType<typeof setTimeout> | undefined;

  const clearCards = async () => {
    phase.value = 'clearing';
    await wait(CLEAR_DURATION);
    cards.value = [];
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
    cards.value = opened.cards.map(c => ({ ...c, isFlipped: false }));
    phase.value = 'dealing';
    await waitUnlessSkipped(DEAL_DURATION);
    phase.value = 'arc';
  };

  /** Opens a pack dropped on the altar. */
  const drop = async (pack: UnopenedBoosterPack) => {
    if (!canPickUp.value) return;
    hiddenPackIds.value.add(pack.id);
    isSkipRequested = false;
    chargeRarity.value = null;
    // The request starts at once: the clearing and the build-up hide its latency.
    const request = source.open(pack.id);
    // it is awaited only after the clearing: keep an early failure from going unhandled meanwhile
    request.catch(() => {});
    stage.startCharge(pack);

    clearTimeout(settleTimeout);
    if (cards.value.length) await clearCards();
    const opened = await charge(pack, request);
    if (opened) await deal(opened);
  };

  const flip = (index: number) => {
    const card = cards.value[index];
    if (phase.value !== 'arc' || !card || card.isFlipped) return;
    card.isFlipped = true;

    if (cards.value.every(c => c.isFlipped)) {
      settleTimeout = setTimeout(() => {
        phase.value = 'grid';
      }, SETTLE_DELAY);
    }
  };

  return {
    phase,
    chargeRarity,
    cards,
    stackPacks,
    canPickUp,
    isShowingCards,
    isSkippable,
    drop,
    skip,
    flip
  };
};

export type PackOpener = ReturnType<typeof usePackOpener>;
