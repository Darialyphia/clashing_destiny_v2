<script setup lang="ts">
import {
  useEventListener,
  usePreferredReducedMotion,
  useWindowSize
} from '@vueuse/core';
import BackButton from '@/shared/components/BackButton.vue';
import FancyButton from '@/ui/components/FancyButton.vue';
import { useToast } from '@/ui/composables/useToast';
import PackCardV2 from './PackCardV2.vue';
import PackStackV2 from './PackStackV2.vue';
import BoosterPackRatesModal from './BoosterPackRatesModal.vue';
import { BOOSTER_PACKS_CATALOG } from '@game/api';
import type {
  OpenerStage,
  BoosterPackSource,
  UnopenedBoosterPack
} from './packOpener.types';
import { arcSlots, gridSlots, slotTransform } from './packLayout';
import { OpenerScene, type ScreenPoint } from './scene/OpenerScene';
import { PACK_SOUND_CUES, STINGERS } from './audio/packAudio';
import { usePackAudio } from './audio/usePackAudio';
import { CLEAR_DURATION, DEAL_DURATION, usePackOpener } from './usePackOpener';
import {
  revealRarity,
  revealTiming,
  type CardReveal,
  type RevealRarity
} from './revealLadder';

const { source, forceReducedMotion = false } = defineProps<{
  source: BoosterPackSource;
  /** plays as if the player preferred reduced motion (dev playground) */
  forceReducedMotion?: boolean;
}>();

const reducedMotionPreference = usePreferredReducedMotion();
const isReducedMotion = computed(
  () => forceReducedMotion || reducedMotionPreference.value === 'reduce'
);

const sceneContainer = useTemplateRef('sceneContainer');
const scene = shallowRef<OpenerScene | null>(null);

const root = useTemplateRef('root');
const cardsLayer = useTemplateRef('cardsLayer');

const slotCenter = (slot: number): ScreenPoint => {
  const rect = root.value
    ?.querySelector(`[data-pack-slot="${slot}"]`)
    ?.getBoundingClientRect();
  if (!rect) return { x: window.innerWidth / 2, y: window.innerHeight / 2 };
  return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
};

/**
 * The slot a legendary reveal holds the spotlight on: the card moves to the center of
 * the screen while the other cards dim, then goes back to its slot.
 */
const spotlightSlot = ref<number | null>(null);
/** How long the spotlit card takes to reach the center: within the legendary's anticipation. */
const SPOTLIGHT_MOVE_MS = 900;
const isSpotlightMoving = computed(
  () => spotlightSlot.value !== null && !isReducedMotion.value
);

/** Where a reveal plays on screen: a legendary's, at the center it moved to. */
const revealPoint = (slot: number): ScreenPoint => {
  if (isSpotlightMoving.value && spotlightSlot.value === slot) {
    const rect = cardsLayer.value?.getBoundingClientRect();
    if (rect) {
      return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    }
  }
  return slotCenter(slot);
};
let spotlightTimeout: ReturnType<typeof setTimeout> | undefined;

// The DOM cards follow the scene's camera: a nudge, a punch-in or a shake.
const CARD_IMPACTS: Record<
  RevealRarity,
  { keyframes: Keyframe[]; ms: number }
> = {
  common: {
    keyframes: [{ scale: 1 }, { scale: 1.006, offset: 0.25 }, { scale: 1 }],
    ms: 300
  },
  rare: {
    keyframes: [{ scale: 1 }, { scale: 1.012, offset: 0.25 }, { scale: 1 }],
    ms: 450
  },
  epic: {
    keyframes: [
      { scale: 1 },
      { scale: 1.05, offset: 0.15, easing: 'ease-in-out' },
      { scale: 1.05, offset: 0.35, easing: 'ease-in-out' },
      { scale: 1 }
    ],
    ms: 1300
  },
  legendary: {
    keyframes: [
      { translate: '0 0', scale: 1 },
      ...Array.from({ length: 9 }, (_, i) => {
        const amplitude = 14 * (1 - i / 9);
        const x = (i % 2 ? 1 : -1) * amplitude * (0.6 + ((i * 37) % 5) / 10);
        const y = (i % 3 ? -1 : 1) * amplitude * 0.6;
        return { translate: `${x}px ${y}px`, scale: 1.03 - i * 0.003 };
      }),
      { translate: '0 0', scale: 1 }
    ],
    ms: 700
  }
};

const playCardImpact = (rarity: RevealRarity) => {
  if (isReducedMotion.value) return;
  const { keyframes, ms } = CARD_IMPACTS[rarity];
  cardsLayer.value?.animate(keyframes, { duration: ms, easing: 'ease-out' });
};

const audio = usePackAudio();

const playRevealSounds = (reveal: CardReveal) => {
  audio.play(STINGERS[revealRarity(reveal.rarity)]);
  if (reveal.isFoil) audio.play(PACK_SOUND_CUES.FOIL_SHIMMER);
  if (reveal.upgradedFrom) audio.play(PACK_SOUND_CUES.RARITY_UPGRADE);
};

const stage: OpenerStage = {
  startCharge: pack => {
    scene.value?.startCharge(pack);
    audio.play(PACK_SOUND_CUES.CHARGE_LOOP);
  },
  setChargeRarity: (rarity, remainingMs) =>
    scene.value?.setChargeRarity(rarity, remainingMs),
  tear: () => {
    scene.value?.tear();
    audio.stop(PACK_SOUND_CUES.CHARGE_LOOP);
    audio.play(PACK_SOUND_CUES.TEAR);
  },
  reseal: async () => {
    audio.stop(PACK_SOUND_CUES.CHARGE_LOOP);
    await scene.value?.reseal();
  },
  anticipateReveal: (slot: number, reveal: CardReveal) => {
    if (revealRarity(reveal.rarity) === 'legendary') {
      clearTimeout(spotlightTimeout);
      spotlightSlot.value = slot;
    }
    scene.value?.anticipateReveal(revealPoint(slot), reveal);
  },
  revealCard: (slot: number, reveal: CardReveal) => {
    scene.value?.revealCard(revealPoint(slot), reveal);
    playRevealSounds(reveal);
    const rarity = revealRarity(reveal.rarity);
    playCardImpact(rarity);
    if (rarity === 'legendary') {
      clearTimeout(spotlightTimeout);
      // the room lights up again as the legendary's reveal winds down
      spotlightTimeout = setTimeout(
        () => {
          spotlightSlot.value = null;
        },
        revealTiming(reveal.rarity).lingerMs * 0.6
      );
    }
  }
};

const { add: addToast } = useToast();
const opener = usePackOpener({
  source,
  stage,
  isReducedMotion: () => isReducedMotion.value,
  onOpenError: error => {
    addToast({
      title: 'Could not open this booster pack',
      description: error instanceof Error ? error.message : undefined,
      variant: 'error'
    });
  },
  onRerollError: error => {
    addToast({
      title: 'Could not reroll this card',
      description: error instanceof Error ? error.message : undefined,
      variant: 'error'
    });
  }
});
defineExpose({ opener, audio });
const {
  phase,
  cards,
  stackPacks,
  openedPackType,
  canPickUp,
  chargeRarity,
  isShowingCards,
  isSkippable,
  canReroll,
  rerollingIndex,
  canRevealAll,
  isRevealingAll
} = opener;

// --- the published rates ------------------------------------------------------------

/**
 * The rates shown are those of the Booster Pack on the table, else of the next one in the
 * stack, else of the first pack type on sale: they stay available with no pack to open.
 */
const ratesPackType = computed(
  () =>
    openedPackType.value ??
    stackPacks.value[0]?.type ??
    Object.values(BOOSTER_PACKS_CATALOG).find(pack => pack.enabled)?.id ??
    null
);
const isRatesModalOpened = ref(false);

onMounted(() => {
  scene.value = new OpenerScene(sceneContainer.value!, {
    reducedMotion: () => isReducedMotion.value
  });
});
onBeforeUnmount(() => {
  scene.value?.dispose();
});

watch(
  [scene, () => source.packs.value],
  ([scene, packs]) => {
    packs?.forEach(pack => scene?.preloadPack(pack));
  },
  { immediate: true }
);

// --- dragging a pack from the stack -------------------------------------------------

const stackRef = useTemplateRef('stack');
const heldPack = ref<UnopenedBoosterPack | null>(null);
const returningPackId = ref<string | null>(null);

const hiddenStackPackIds = computed(() =>
  [heldPack.value?.id, returningPackId.value].filter((id): id is string => !!id)
);

const pointOf = (event: PointerEvent): ScreenPoint => ({
  x: event.clientX,
  y: event.clientY
});

const onPickUp = (pack: UnopenedBoosterPack, event: PointerEvent) => {
  if (!canPickUp.value || heldPack.value || !scene.value) return;
  heldPack.value = pack;
  scene.value.setStackAnchor(stackRef.value?.anchor() ?? pointOf(event));
  scene.value.pickUp(pack, pointOf(event));
  audio.play(PACK_SOUND_CUES.DRAG_PICKUP);
  void opener.pickUp();
};

let isPackOverAltar = false;
const setAltarHover = (isOver: boolean) => {
  if (isOver && !isPackOverAltar) audio.play(PACK_SOUND_CUES.HOVER_OVER_ALTAR);
  isPackOverAltar = isOver;
  scene.value?.setAltarHover(isOver);
};

const onDropPack = async (event: PointerEvent) => {
  const pack = heldPack.value;
  if (!pack || !scene.value) return;
  heldPack.value = null;
  setAltarHover(false);

  if (scene.value.isOverAltar(pointOf(event)) && canPickUp.value) {
    audio.play(PACK_SOUND_CUES.DROP);
    void opener.drop(pack);
    return;
  }
  returningPackId.value = pack.id;
  await scene.value.returnToStack();
  returningPackId.value = null;
};

// --- flipping cards: click, or hold and sweep ---------------------------------------

let isSweeping = false;

const slotAt = ({ x, y }: ScreenPoint) => {
  const element = document
    .elementFromPoint(x, y)
    ?.closest<HTMLElement>('[data-pack-slot]');
  return element ? Number(element.dataset.packSlot) : null;
};

useEventListener(
  'pointermove',
  (event: PointerEvent) => {
    if (heldPack.value && scene.value) {
      scene.value.dragTo(pointOf(event));
      setAltarHover(scene.value.isOverAltar(pointOf(event)));
    }
    if (isSweeping) {
      const slot = slotAt(pointOf(event));
      if (slot !== null) opener.flip(slot);
    }
    parallax.value = {
      x: event.clientX / window.innerWidth - 0.5,
      y: event.clientY / window.innerHeight - 0.5
    };
  },
  { passive: true }
);

const onPointerUp = (event: PointerEvent) => {
  isSweeping = false;
  void onDropPack(event);
};
useEventListener('pointerup', onPointerUp);
useEventListener('pointercancel', onPointerUp);

// --- tap to skip, or press and sweep to flip -----------------------------------------

const isFastDeal = ref(false);
const onStagePointerDown = (event: PointerEvent) => {
  // the press picked a pack up from the stack
  if (heldPack.value) return;

  if (isSkippable.value || isRevealingAll.value) {
    isFastDeal.value = true;
    stopDealSounds();
    opener.skip();
    return;
  }

  if (isShowingCards.value) {
    isSweeping = true;
    // touch captures the pointer where it went down: release it so the sweep reaches every card
    (event.target as Element).releasePointerCapture?.(event.pointerId);
    const slot = slotAt(pointOf(event));
    if (slot !== null) opener.flip(slot);
  }
};

// --- card layout --------------------------------------------------------------------

const { width, height } = useWindowSize();
const parallax = ref({ x: 0, y: 0 });

// the cards mount at the pack and fly to their slot on the next frame
const hasLanded = ref(false);

// a card-deal sound as each card leaves the pack
let dealSoundTimeouts: ReturnType<typeof setTimeout>[] = [];
const stopDealSounds = () => {
  dealSoundTimeouts.forEach(clearTimeout);
  dealSoundTimeouts = [];
};
const playDealSounds = () => {
  stopDealSounds();
  // skipped already: the cards land at once
  if (isFastDeal.value) {
    audio.play(PACK_SOUND_CUES.CARD_DEAL);
    return;
  }
  dealSoundTimeouts = cards.value.map((_, index) =>
    setTimeout(
      () => audio.play(PACK_SOUND_CUES.CARD_DEAL),
      index * DEAL_STAGGER
    )
  );
};
onBeforeUnmount(stopDealSounds);

watch(rerollingIndex, index => {
  if (index !== null) audio.play(PACK_SOUND_CUES.REROLL_DISSOLVE);
});

const onRevealAll = () => {
  if (!canRevealAll.value) return;
  audio.play(PACK_SOUND_CUES.REVEAL_ALL);
  void opener.revealAll();
};

watch(phase, async (next, previous) => {
  if (next === 'charging') isFastDeal.value = false;
  if (next === 'dealing') {
    playDealSounds();
    hasLanded.value = false;
    await nextTick();
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        hasLanded.value = true;
      })
    );
  }
  if (next === 'clearing') {
    scene.value?.clearReveals();
    clearTimeout(spotlightTimeout);
    spotlightSlot.value = null;
    setTimeout(() => scene.value?.flareAltar(), CLEAR_DURATION * 0.7);
  }
  if (previous === 'dealing' && next === 'arc') hasLanded.value = true;
});

watch([isShowingCards, chargeRarity], () => {
  scene.value?.setAltarRarity(isShowingCards.value ? chargeRarity.value : null);
});

const relativeToCenter = (point: ScreenPoint) => ({
  x: point.x - width.value / 2,
  y: point.y - height.value / 2
});

const slots = computed(() => {
  const viewport = { width: width.value, height: height.value };
  return phase.value === 'grid'
    ? gridSlots(cards.value.length, viewport)
    : arcSlots(cards.value.length, viewport);
});

const DEAL_STAGGER = 70;

const cardStyles = computed(() => {
  const count = cards.value.length;
  return cards.value.map((_, index) => {
    if (phase.value === 'dealing' && !hasLanded.value && scene.value) {
      const origin = relativeToCenter(scene.value.packOrigin);
      return {
        transform: `translate3d(${origin.x}px, ${origin.y}px, 0) rotateZ(${(index - count / 2) * 8}deg) scale(0.12)`,
        opacity: 0,
        transition: 'none'
      };
    }

    if (phase.value === 'clearing' && isReducedMotion.value) {
      // no motion: the cards fade where they are
      return {
        transform: slotTransform(slots.value[index]),
        opacity: 0,
        transition: `opacity ${CLEAR_DURATION}ms`
      };
    }

    if (phase.value === 'clearing' && scene.value) {
      const altar = relativeToCenter(scene.value.altarCenter);
      return {
        transform: `translate3d(${altar.x}px, ${altar.y}px, -200px) rotateZ(540deg) scale(0)`,
        opacity: 0,
        transition: `transform ${CLEAR_DURATION}ms var(--ease-in-3) ${index * 25}ms, opacity ${CLEAR_DURATION}ms var(--ease-in-3)`
      };
    }

    const slot = slots.value[index];

    // a legendary's reveal plays at the center of the screen, upright
    if (isSpotlightMoving.value && spotlightSlot.value === index) {
      return {
        transform: `translate3d(0, 0, 0) rotateZ(0deg) scale(${slot.scale})`,
        opacity: 1,
        transition: `transform ${SPOTLIGHT_MOVE_MS}ms var(--ease-in-out-3)`
      };
    }

    let transition = `transform 0.8s var(--ease-spring-3) ${index * 40}ms`;
    if (phase.value === 'dealing') {
      const duration = isFastDeal.value
        ? 250
        : DEAL_DURATION - DEAL_STAGGER * (count - 1);
      const delay = isFastDeal.value ? 0 : index * DEAL_STAGGER;
      transition = `transform ${duration}ms cubic-bezier(0.2, 1.25, 0.35, 1) ${delay}ms, opacity 200ms linear ${delay}ms`;
    }
    if (isReducedMotion.value) transition = 'transform 0.3s, opacity 0.3s';
    return {
      transform: slotTransform(slot),
      opacity: 1,
      transition
    };
  });
});

const rigStyle = computed(() => {
  if (phase.value !== 'arc' || isReducedMotion.value) return {};
  return {
    transform: `rotateX(${-parallax.value.y * 6}deg) rotateY(${parallax.value.x * 8}deg)`
  };
});

const isStackEmpty = computed(
  () => !!source.packs.value && stackPacks.value.length === 0
);
</script>

<template>
  <div
    ref="root"
    class="pack-opener"
    :class="{ 'is-holding': !!heldPack }"
    @pointerdown="onStagePointerDown"
  >
    <div ref="sceneContainer" class="scene" />

    <div ref="cardsLayer" class="cards-layer">
      <div class="cards-rig" :style="rigStyle">
        <div
          v-for="(card, index) in cards"
          :key="`${index}-${card.blueprint.id}-${card.rerolledFrom ?? ''}`"
          class="card-slot"
          :class="{
            'is-out-of-spotlight':
              spotlightSlot !== null && spotlightSlot !== index,
            'is-in-spotlight': spotlightSlot === index
          }"
          :style="cardStyles[index]"
        >
          <PackCardV2
            :card="card"
            :slot-index="index"
            :is-interactive="isShowingCards"
            :is-reduced-motion="isReducedMotion"
            :is-dissolving="rerollingIndex === index"
            @hover="audio.play(PACK_SOUND_CUES.CARD_HOVER)"
          />
          <button
            v-if="canReroll && card.isFlipped"
            class="reroll-button"
            @pointerdown.stop
            @click="opener.reroll(index)"
          >
            Reroll
          </button>
        </div>
      </div>
    </div>

    <Transition name="hint">
      <p
        v-if="phase === 'idle' && !isStackEmpty"
        class="hint dual-text"
        data-text="Drag a pack onto the altar"
      >
        Drag a pack onto the altar
      </p>
      <p v-else-if="phase === 'charging'" class="hint is-faint">Tap to skip</p>
    </Transition>

    <Transition name="hint">
      <div v-if="canRevealAll" class="reveal-all" @pointerdown.stop>
        <FancyButton
          size="sm"
          variant="info"
          text="Reveal all"
          @click="onRevealAll"
        />
      </div>
    </Transition>

    <div class="back-button">
      <BackButton />
    </div>

    <!-- the modal sits in a portal: nothing in it flips, skips or picks up anything -->
    <div v-if="ratesPackType" class="rates-button" @pointerdown.stop>
      <FancyButton
        size="sm"
        variant="info"
        text="Rates"
        @click="isRatesModalOpened = true"
      />
    </div>
    <BoosterPackRatesModal
      v-if="ratesPackType"
      v-model:is-opened="isRatesModalOpened"
      :pack-type="ratesPackType"
    />

    <div class="stack-area">
      <PackStackV2
        v-if="!isStackEmpty"
        ref="stack"
        :packs="stackPacks"
        :hidden-pack-ids="hiddenStackPackIds"
        :is-disabled="!canPickUp"
        @pick-up="onPickUp"
      />
      <div v-else-if="phase === 'idle' || phase === 'grid'" class="empty">
        <p>You have no pack to open right now.</p>
        <FancyButton
          size="md"
          variant="info"
          text="Buy more packs"
          :to="{ name: 'Shop' }"
        />
      </div>
    </div>
  </div>
</template>

<style scoped lang="postcss">
.pack-opener {
  position: fixed;
  inset: 0;
  overflow: hidden;
  user-select: none;
  &.is-holding {
    cursor: grabbing;
  }
}

.scene {
  position: absolute;
  inset: 0;
}

.cards-layer {
  position: absolute;
  inset: 0;
  perspective: 1400px;
  pointer-events: none;
}

.cards-rig {
  position: absolute;
  inset: 0;
  transform-style: preserve-3d;
  transition: transform 0.6s var(--ease-out-3);
}

.card-slot {
  position: absolute;
  top: 50%;
  left: 50%;
  margin-left: calc(var(--card-v3-width) * -1);
  margin-top: calc(var(--card-v3-height) * -1);
  transform-style: preserve-3d;
  pointer-events: auto;
  will-change: transform;
  &:hover {
    z-index: 1;
  }
  &.is-in-spotlight {
    z-index: 2;
  }
  /*
   * The room dims around a legendary reveal. A shade in front of the card, since a
   * filter or an opacity on the card would flatten its 3D flip.
   */
  &::after {
    content: '';
    position: absolute;
    inset: 0;
    border-radius: 6%;
    background: hsl(250 40% 3% / 0.7);
    pointer-events: none;
    opacity: 0;
    transform: translateZ(4px);
    transition: opacity 0.6s var(--ease-out-2);
  }
  &.is-out-of-spotlight::after {
    opacity: 1;
  }
}

.hint {
  position: absolute;
  left: 50%;
  bottom: 8%;
  translate: -50% 0;
  font-size: var(--font-size-5);
  pointer-events: none;
  white-space: nowrap;
  &.is-faint {
    font-size: var(--font-size-2);
    opacity: 0.5;
  }
}

.reveal-all {
  position: absolute;
  left: 50%;
  bottom: 6%;
  translate: -50% 0;
  opacity: 0.8;
}

.reroll-button {
  position: absolute;
  left: 50%;
  bottom: var(--size-5);
  translate: -50% 0;
  padding: var(--size-1) var(--size-4);
  border: solid 1px hsl(from var(--rarity-epic) h s l / 0.8);
  border-radius: var(--radius-round);
  background: hsl(0 0% 0% / 0.75);
  color: white;
  font-size: var(--font-size-3);
  opacity: 0;
  /*
   * A flipped foil card tilts towards the cursor (up to 15° on each axis), and its
   * bottom edge comes up to ~50px towards the camera: the button sits in front of
   * that, or the card takes its clicks.
   */
  transform: translateZ(64px);
  transition: opacity 0.2s;
  .card-slot:hover &,
  &:focus-visible {
    opacity: 1;
  }
  @media (hover: none) {
    opacity: 1;
  }
}

.hint-enter-active,
.hint-leave-active {
  transition: opacity 0.4s;
}
.hint-enter-from,
.hint-leave-to {
  opacity: 0;
}

.back-button {
  position: absolute;
  top: var(--size-6);
  left: var(--size-6);
}

.rates-button {
  position: absolute;
  top: var(--size-6);
  right: var(--size-6);
}

.stack-area {
  position: absolute;
  left: var(--size-8);
  bottom: var(--size-8);
}

.empty {
  display: flex;
  flex-direction: column;
  gap: var(--size-3);
}
</style>
