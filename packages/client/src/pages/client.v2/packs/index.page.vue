<script setup lang="ts">
import { onKeyStroke, useEventListener } from '@vueuse/core';
import { assets } from '@/assets';
import { BOOSTER_PACKS_CATALOG } from '@game/api';
import type { PackType } from '@game/api/src/convex/card/card.constants';
import { useConvexPackSource } from '@/card/components/packV2/useConvexPackSource';
import { useStage } from '@/client-v2/composables/useStage';
import { useToast } from '@/ui/composables/useToast';
import { getErrorMessage } from '@/utils/formatters';
import LegendTitle from './LegendTitle.vue';
import PackCards from './PackCards.vue';
import PackOdds from './PackOdds.vue';
import { RitualScene, type ScreenPoint, type Slash } from './scene/RitualScene';
import { usePackRitual } from './usePackRitual';

definePage({
  name: 'ClientV2Packs',
  meta: {
    requiresAuth: true
  }
});

const { isMotionReduced } = useStage();
const { add: addToast } = useToast();
const router = useRouter();

const container = useTemplateRef('container');
const cardsRef = useTemplateRef('cardsLayer');
const scene = shallowRef<RitualScene | null>(null);
const middle = () => cardsRef.value!.middle();
const pointOf = (index: number) => cardsRef.value!.centerOfSlot(index);

const showError = (title: string) => (error: unknown) =>
  addToast({ title, description: getErrorMessage(error), variant: 'error' });
const ritual = usePackRitual({
  source: useConvexPackSource(),
  scene: () => scene.value,
  pointOf,
  middle,
  onOpenError: showError('This pack could not be opened'),
  onRerollError: showError('This card could not be rerolled')
});
const {
  phase,
  cards,
  legend,
  packs,
  packCount,
  packType,
  isShowing,
  isBusy,
  canOpen,
  open,
  cut,
  finish,
  canRevealAll,
  revealAll,
  canReroll
} = ritual;

// there is only one kind of pack: they all look the same
const icon = BOOSTER_PACKS_CATALOG.CORE_STANDARD.icon;
onMounted(() => {
  scene.value = new RitualScene(container.value!, {
    icon,
    reducedMotion: () => isMotionReduced.value
  });
  scene.value.setPackCount(packCount.value);
  void scene.value.arrive();
});
onBeforeUnmount(() => {
  scene.value?.dispose();
  scene.value = null;
});
watch(packCount, count => scene.value?.setPackCount(count));

const legendCard = computed(() =>
  legend.value ? cards.value[legend.value.index] : null
);
/** nothing but the show: the controls would only be in the way */
const isImmersed = computed(
  () => !!legend.value || (phase.value !== 'idle' && !isShowing.value)
);

// --- the pointer: takes a pack, holds the blade, flips the cards
const isPicking = ref(false);
watch([phase, canReroll], () => {
  isPicking.value = false;
});
const isOverPack = ref(false);
const isHolding = ref(false);
let pressedAt: ScreenPoint | null = null;
let isSweeping = false;

const pointer = (event: PointerEvent): ScreenPoint => ({
  x: event.clientX,
  y: event.clientY
});
const distance = (a: ScreenPoint, b: ScreenPoint) =>
  Math.hypot(a.x - b.x, a.y - b.y);

const press = (event: PointerEvent) => {
  if (event.button !== 0) return;
  const point = pointer(event);
  // touch keeps the pointer where it went down: let it reach the other cards
  (event.target as Element).releasePointerCapture?.(event.pointerId);

  if (phase.value === 'idle') {
    if (!scene.value?.grab(point)) return;
    pressedAt = point;
    isHolding.value = true;
    return;
  }
  if (phase.value === 'ready') {
    pressedAt = point;
    return;
  }
  if (ritual.tap()) return;
  const index = cardsRef.value!.slotAt(point);
  if (isPicking.value) {
    if (index !== null) void ritual.reroll(index);
    isPicking.value = false;
    return;
  }
  isSweeping = true;
  if (index !== null) void ritual.flip(index);
};

/** the blade went through the pack, and came out of the other side */
const isThrough = ({ from, to }: Slash) => {
  const pack = scene.value!.packOnScreen;
  const length = distance(from, to);
  if (length < pack.height * 0.7) return false;
  const along = { x: (to.x - from.x) / length, y: (to.y - from.y) / length };
  const gone = (pack.x - from.x) * along.x + (pack.y - from.y) * along.y;
  const aside = Math.abs(
    (pack.x - from.x) * along.y - (pack.y - from.y) * along.x
  );
  return aside < pack.width * 0.62 && length > gone + pack.width * 0.3;
};

useEventListener('pointermove', (event: PointerEvent) => {
  const point = pointer(event);
  const stage = scene.value;
  if (!stage) return;
  stage.lookTowards(
    point.x / window.innerWidth - 0.5,
    point.y / window.innerHeight - 0.5
  );
  if (isHolding.value) stage.dragTo(point);
  else if (phase.value === 'idle') isOverPack.value = stage.hoverPack(point);

  if (phase.value === 'ready' && pressedAt) {
    stage.trail(point);
    const slash = { from: pressedAt, to: point };
    if (isThrough(slash)) {
      pressedAt = null;
      void cut(slash);
    }
  }
  if (isSweeping && !isBusy.value) {
    const index = cardsRef.value!.slotAt(point);
    if (index !== null) void ritual.flip(index);
  }
});
const letGo = (event: PointerEvent) => {
  isSweeping = false;
  const from = pressedAt;
  pressedAt = null;
  if (!from) return;
  const point = pointer(event);
  const isTap = distance(from, point) < 14;
  if (isHolding.value) {
    isHolding.value = isOverPack.value = false;
    if (isTap || scene.value!.isOverAltar(point)) void open();
    else void scene.value!.putBack();
  } else if (phase.value === 'ready' && isTap) void cut(null);
};
useEventListener('pointerup', letGo);
useEventListener('pointercancel', letGo);

const next = () => {
  if (phase.value === 'ready') void cut(null);
  else if (canRevealAll.value) void revealAll();
  else if (canOpen.value) void open();
  else ritual.tap();
};
onKeyStroke([' ', 'Enter'], event => {
  if ((event.target as Element).closest('button, a, input')) return;
  event.preventDefault();
  if (!event.repeat) next();
});

const areOddsOpen = ref(false);
/** back to the shop or the collection when the player comes from there */
const leave = () => {
  const { back } = window.history.state as { back?: string | null };
  if (back?.startsWith('/client/v2')) router.back();
  else router.push({ name: 'ClientV2Home' });
};
onKeyStroke('Escape', () => {
  if (areOddsOpen.value || isImmersed.value) return;
  if (isPicking.value) isPicking.value = false;
  else leave();
});

const newCount = computed(() => cards.value.filter(card => card.isNew).length);
</script>

<template>
  <main
    class="packs"
    :class="{
      'is-over-pack': isOverPack && phase === 'idle',
      'is-holding': isHolding,
      'is-blade': phase === 'ready'
    }"
    @pointerdown="press"
  >
    <div ref="container" class="scene" />
    <PackCards
      ref="cardsLayer"
      :ritual="ritual"
      :burst-from="() => scene!.packOnScreen"
      :altar="() => scene!.altarOnScreen"
      :is-picking="isPicking"
      @land="index => scene?.thud(pointOf(index))"
    />

    <Transition name="legend">
      <LegendTitle
        v-if="legendCard && legend!.step !== 'landed'"
        :blueprint="legendCard.blueprint"
        :is-foil="legendCard.isFoil"
        :is-named="legend!.isNamed && legend!.step === 'shown'"
      />
    </Transition>

    <Transition name="hud">
      <header v-if="!isImmersed" class="hud" @pointerdown.stop>
        <button class="btn px-cut" @click="leave">
          <i class="i-mdi-arrow-left" />
          Back
        </button>
        <div class="right">
          <p v-if="packs" class="count">
            <img :src="assets[`ui/packs/${icon}`].path" alt="" />
            {{ packCount }} {{ packCount === 1 ? 'pack' : 'packs' }}
          </p>
          <div class="odds-anchor">
            <button
              class="btn px-cut"
              :aria-expanded="areOddsOpen"
              @pointerdown.stop
              @click="areOddsOpen = !areOddsOpen"
            >
              Odds
            </button>
            <PackOdds
              v-if="areOddsOpen"
              :pack-type="(packType ?? 'CORE_STANDARD') as PackType"
              @close="areOddsOpen = false"
            />
          </div>
        </div>
      </header>
    </Transition>

    <Transition name="hint" mode="out-in">
      <div v-if="phase === 'idle' && packCount" key="idle" class="hint">
        <strong>
          {{ isHolding ? 'Drop it on the altar' : 'Choose a pack' }}
        </strong>
        <span v-if="!isHolding">Tap one, or drag it onto the altar</span>
      </div>
      <div v-else-if="phase === 'idle' && packs" key="empty" class="hint">
        <strong>You have no packs</strong>
        <RouterLink
          class="btn is-main px-cut"
          :to="{ name: 'ClientV2Shop' }"
          @pointerdown.stop
        >
          Go to the shop
        </RouterLink>
      </div>
      <div v-else-if="phase === 'ready'" key="ready" class="hint is-ready">
        <strong>Slash it open</strong>
      </div>
      <div
        v-else-if="phase === 'arc' && !legend"
        key="arc"
        class="actions"
        @pointerdown.stop
      >
        <button
          class="btn big px-cut"
          :disabled="!canRevealAll"
          @click="revealAll"
        >
          Reveal all
        </button>
      </div>
      <div
        v-else-if="phase === 'grid' && !legend"
        key="grid"
        class="actions is-grid"
        @pointerdown.stop
      >
        <p class="outcome">
          <template v-if="isPicking">Choose the card to trade</template>
          <template v-else-if="newCount">
            {{ newCount }} new {{ newCount === 1 ? 'card' : 'cards' }}
          </template>
          <template v-else>You had them all already</template>
        </p>
        <div class="row">
          <button
            class="btn big px-cut"
            :disabled="!canReroll"
            :aria-pressed="isPicking"
            @click="isPicking = !isPicking"
          >
            {{
              isPicking
                ? 'Keep them all'
                : ritual.isRerollUsed.value
                  ? 'Reroll used'
                  : 'Reroll a card'
            }}
          </button>
          <button
            v-if="packCount"
            class="btn big next px-cut"
            :disabled="!canOpen"
            @click="open"
          >
            Open another
          </button>
          <RouterLink
            v-else
            class="btn big is-main px-cut"
            :to="{ name: 'ClientV2Shop' }"
          >
            Get more packs
          </RouterLink>
          <button class="btn big px-cut" :disabled="isBusy" @click="finish">
            Done
          </button>
        </div>
      </div>
    </Transition>

    <Transition name="hint">
      <p v-if="legend?.step === 'shown' && legend.isNamed" class="skip">
        Tap to continue
      </p>
    </Transition>

    <!-- the guide of the blade, across the pack -->
    <i v-if="phase === 'ready'" class="guide" />
  </main>
</template>

<style scoped lang="postcss">
.packs {
  overflow: hidden;
  background: black;
  user-select: none;
  touch-action: none;
  &.is-over-pack {
    cursor: grab;
  }
  &.is-holding {
    cursor: grabbing;
  }
  &.is-blade {
    cursor: crosshair;
  }
}
.scene {
  position: absolute;
  inset: 0;
}

.hud {
  position: absolute;
  inset: 2rem 2.5rem auto;
  display: flex;
  justify-content: space-between;
  align-items: start;
  font-size: 1.25rem;
  pointer-events: none;
  > * {
    pointer-events: auto;
  }
}
.right {
  display: flex;
  align-items: center;
  gap: 1.6rem;
}
.count {
  display: flex;
  align-items: center;
  gap: 0.7rem;
  font: 700 2rem/1 var(--display);
  text-shadow: 0 0.15rem 0 var(--ink);
  img {
    height: 3.2rem;
    width: auto;
  }
}
.odds-anchor {
  position: relative;
}

.hint,
.actions {
  position: absolute;
  left: 50%;
  bottom: 2.4rem;
  translate: -50%;
  display: grid;
  justify-items: center;
  gap: 0.5rem;
  text-align: center;
  white-space: nowrap;
}
.hint {
  bottom: 4rem;
  text-shadow:
    0 0.2rem 0 var(--ink),
    0 0 1.4rem var(--ink);
  strong {
    font: 800 3.6rem/1 var(--display);
  }
  span {
    font-size: 1.3rem;
    color: var(--soft);
  }
  .btn {
    font-size: 1.4rem;
    margin-top: 0.5rem;
    text-shadow: none;
  }
  &.is-ready strong {
    font-size: 5rem;
    animation: urge 0.7s ease-in-out infinite alternate;
  }
}
@keyframes urge {
  to {
    transform: scale(1.06);
  }
}
.outcome {
  font: 700 1.9rem/1.1 var(--display);
  text-shadow:
    0 0.15rem 0 var(--ink),
    0 0 1.2rem var(--ink);
}
.row {
  display: flex;
  align-items: center;
  gap: 1rem;
}
.big {
  font-size: 1.45rem;
}
/* beside the cards: there is no room under them */
.is-compact .is-grid {
  left: auto;
  right: 2.5rem;
  translate: none;
  justify-items: stretch;
  .row {
    flex-direction: column;
    align-items: stretch;
  }
}
.next {
  height: 2.9em;
  padding: 0 1.8em;
  font: 800 2rem/1 var(--display);
  color: #3a1603;
  background: linear-gradient(#fff1c2, #ffc24d 14% 50%, #f09a24 52%, #ffb53d);
}

.skip {
  position: absolute;
  right: 3rem;
  bottom: 1.6rem;
  font-size: 1.2rem;
  color: var(--soft);
}

.guide {
  position: absolute;
  left: 50%;
  top: 48%;
  width: 34rem;
  height: 0.5rem;
  translate: -50% -50%;
  rotate: -24deg;
  pointer-events: none;
  background: linear-gradient(90deg, #fff0, #ffffffd9 70%, #fff);
  clip-path: polygon(0 50%, 100% 0, 92% 50%, 100% 100%);
  animation: guide 1.5s cubic-bezier(0.6, 0, 0.3, 1) 0.35s infinite both;
}
@keyframes guide {
  from {
    opacity: 0;
    mask: linear-gradient(90deg, #000 0 0) 0 / 0% no-repeat;
  }
  30% {
    opacity: 0.9;
  }
  60% {
    mask: linear-gradient(90deg, #000 0 0) 0 / 100% no-repeat;
  }
  75%,
  to {
    opacity: 0;
    mask: linear-gradient(90deg, #000 0 0) 0 / 100% no-repeat;
  }
}

.hud-enter-active,
.hud-leave-active,
.hint-enter-active,
.hint-leave-active {
  transition: opacity 0.25s;
}
.hint-enter-active {
  transition: opacity 0.4s;
}
.hud-enter-from,
.hud-leave-to,
.hint-enter-from,
.hint-leave-to {
  opacity: 0;
}
.legend-enter-active,
.legend-leave-active {
  /* what is inside moves: see LegendTitle.vue */
  transition: opacity 0.6s;
}
</style>
