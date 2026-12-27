<script setup lang="ts">
import { useWindowSize } from '@vueuse/core';
import gsap from 'gsap';
import { CARD_KINDS } from '@game/engine/src/card/card.enums';
import PackCardV2 from '@/card/components/packV2/PackCardV2.vue';
import { PACK_SOUND_CUES } from '@/card/components/packV2/audio/packAudio';
import { arcSlots, type CardSlot } from '@/card/components/packV2/packLayout';
import { rarityRank } from '@/card/components/packV2/packRarity';
import PixelSprite from '@/client-v2/components/PixelSprite.vue';
import { useStage } from '@/client-v2/composables/useStage';
import CardCracks from './CardCracks.vue';
import type { ScreenPoint } from './scene/RitualScene';
import {
  BEATS,
  CLEAR_MS,
  DEAL_MS,
  type PackRitual,
  type RitualCard
} from './usePackRitual';

/** The cards of the pack, over the scene: where they are, and how they get there. */
const { ritual, burstFrom, altar, isPicking } = defineProps<{
  ritual: PackRitual;
  /** where the pack is on screen */
  burstFrom: () => ScreenPoint;
  altar: () => ScreenPoint;
  /** the player chooses a card to trade */
  isPicking: boolean;
}>();
const emit = defineEmits<{ land: [index: number] }>();

const { isMotionReduced, isCompact, scale: uiScale } = useStage();
const { phase, cards, legend, isShowing, rerollingIndex, audio } = ritual;
const { width, height } = useWindowSize();

const CARD = { width: 254, height: 368 };
const layer = useTemplateRef('layer');
const elements = useTemplateRef<HTMLElement[]>('slots');

/** where a legendary is shown, a little above the middle */
const middle = () => ({ x: width.value / 2, y: height.value * 0.46 });
const centerOfSlot = (index: number): ScreenPoint => {
  const rect = layer.value
    ?.querySelector(`[data-pack-slot="${index}"]`)
    ?.getBoundingClientRect();
  return rect
    ? { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 }
    : middle();
};
/** the card under the pointer */
const slotAt = ({ x, y }: ScreenPoint) => {
  const card = document
    .elementFromPoint(x, y)
    ?.closest<HTMLElement>('[data-pack-slot]');
  return card ? Number(card.dataset.packSlot) : null;
};
defineExpose({ centerOfSlot, slotAt, middle });

/** once they are all known: rows, clear of the buttons, with room for what is written under each card */
const rowSlots = (count: number): CardSlot[] => {
  const rem = 16 * uiScale.value;
  const columns = Math.min(4, count);
  const rows = Math.ceil(count / columns);
  // the buttons are under the cards, or beside them on a phone
  const margin = isCompact.value
    ? { left: 11, right: 21, top: 1, bottom: 0.6 }
    : { left: 10, right: 10, top: 3.2, bottom: 11 };
  const free = {
    width: width.value - (margin.left + margin.right) * rem,
    height: height.value - (margin.top + margin.bottom) * rem
  };
  const tag = 2.8 * rem;
  const spread = 1.14 + Math.max(0, width.value / height.value - 1.5) * 0.12;
  const row = free.height / rows;
  const scale = Math.min(
    1,
    (row - tag) / CARD.height,
    free.width / (columns * CARD.width * spread)
  );
  return Array.from({ length: count }, (_, index) => ({
    x:
      ((margin.left - margin.right) / 2) * rem +
      ((index % columns) - (columns - 1) / 2) * CARD.width * scale * spread,
    y:
      margin.top * rem +
      (Math.floor(index / columns) + 0.5) * row -
      tag / 2 -
      height.value / 2,
    z: 0,
    rotateZ: 0,
    scale
  }));
};
const places = computed(() => {
  const viewport = { width: width.value, height: height.value };
  return phase.value === 'grid'
    ? rowSlots(cards.value.length)
    : arcSlots(cards.value.length, viewport);
});
const poseOf = ({ x, y, z, rotateZ, scale }: CardSlot) => ({
  x,
  y,
  z,
  rotation: rotateZ,
  rotationX: 0,
  scale,
  opacity: 1
});
const fromCenter = (point: ScreenPoint) => ({
  x: point.x - width.value / 2,
  y: point.y - height.value / 2
});

const settle = (duration: number, ease = 'back.out(1.3)', stagger = 0.03) => {
  elements.value?.forEach((element, index) => {
    gsap.killTweensOf(element);
    gsap.to(element, {
      ...poseOf(places.value[index]),
      duration: isMotionReduced.value ? 0 : duration,
      delay: index * stagger,
      ease
    });
  });
};

/** out of the pack, around the pillar of light, then down to their place */
const deal = () => {
  const origin = fromCenter(burstFrom());
  const count = cards.value.length;
  const reach = Math.min(width.value * 0.6, height.value) * 0.42;
  const flight = DEAL_MS / 1000 - 0.35;
  elements.value?.forEach((element, index) => {
    const place = places.value[index];
    if (isMotionReduced.value) {
      gsap.set(element, poseOf(place));
      return;
    }
    const start = (index / count) * Math.PI * 2 - Math.PI / 2;
    const state = { t: 0 };
    gsap.set(element, { ...origin, scale: 0.05, opacity: 0 });
    gsap.to(state, {
      t: 1,
      duration: flight,
      delay: index * 0.045,
      ease: 'power1.inOut',
      onStart: () => audio.cues.play(PACK_SOUND_CUES.CARD_DEAL),
      onUpdate: () => {
        const { t } = state;
        const out = gsap.parseEase('expo.out')(Math.min(1, t / 0.5));
        const down = gsap.parseEase('power3.inOut')(
          gsap.utils.clamp(0, 1, (t - 0.38) / 0.62)
        );
        const angle = start + t * Math.PI * 1.7;
        const ring = {
          x: origin.x + Math.cos(angle) * reach * 1.7 * out,
          y: origin.y + Math.sin(angle) * reach * 0.62 * out
        };
        const mix = gsap.utils.interpolate;
        gsap.set(element, {
          x: mix(ring.x, place.x, down),
          y: mix(ring.y, place.y, down) - Math.sin(down * Math.PI) * 40,
          // those that pass behind the pillar are further away
          z: mix(Math.sin(angle) * 260, place.z, down),
          scale: mix(place.scale * (0.08 + out * 0.5), place.scale, down),
          rotation: mix(angle * 57 * (1 - t), place.rotateZ, down),
          rotationX: 55 * out * (1 - down),
          opacity: Math.min(1, t * 9)
        });
      },
      onComplete: () => emit('land', index)
    });
  });
};

const swallow = () => {
  const target = fromCenter(altar());
  elements.value?.forEach((element, index) => {
    gsap.killTweensOf(element);
    gsap.to(element, {
      ...(isMotionReduced.value ? {} : { ...target, scale: 0, rotation: 420 }),
      opacity: 0,
      z: -200,
      duration: CLEAR_MS / 1000 - 0.2,
      delay: index * 0.025,
      ease: 'power3.in'
    });
  });
};

/**
 * They are put in the page one at a time while the pack charges, out of sight: all of them at once
 * would be felt in the middle of the burst.
 */
const isInPack = computed(() =>
  ['placing', 'charging', 'ready', 'cutting'].includes(phase.value)
);
const readyCount = ref(0);
let preparing: ReturnType<typeof setTimeout> | undefined;
const prepareNext = () => {
  if (readyCount.value >= cards.value.length) return;
  readyCount.value++;
  preparing = setTimeout(prepareNext, 110);
};
const cardsInPage = computed(() =>
  isInPack.value ? cards.value.slice(0, readyCount.value) : cards.value
);

// what a pack holds is only known once it is on the altar
watch(
  () => cards.value.length,
  count => {
    clearTimeout(preparing);
    readyCount.value = 0;
    if (count && isInPack.value) preparing = setTimeout(prepareNext, 100);
  }
);
watch(phase, async next => {
  if (!isInPack.value) clearTimeout(preparing);
  if (next === 'dealing') {
    await nextTick();
    deal();
  }
  if (next === 'grid') settle(0.8);
  if (next === 'clearing') swallow();
});
watch([width, height], () => {
  if (isShowing.value && !legend.value) settle(0);
});

// --- a legendary: its card leaves the others, and comes back from the light
watch(
  () => legend.value?.step,
  step => {
    const all = elements.value;
    if (!all) return;
    if (!step) {
      settle(0.75, 'power3.inOut', 0);
      return;
    }
    const { index } = legend.value!;
    const element = all[index];
    const scale = places.value[index].scale * 1.22;
    const center = { ...fromCenter(middle()), z: 120, rotation: 0 };
    const still = isMotionReduced.value;
    if (step === 'focus') {
      gsap.killTweensOf(all);
      gsap.to(element, {
        ...center,
        scale,
        duration: still ? 0 : 1.1,
        ease: 'power3.inOut'
      });
      all.forEach((other, i) => {
        if (other === element) return;
        gsap.to(other, {
          x: places.value[i].x * 1.25,
          y: `+=${height.value * 0.22}`,
          z: -300,
          opacity: 0,
          duration: 0.8,
          ease: 'power2.in'
        });
      });
    }
    if (step === 'shown') gsap.set(element, { opacity: 0 });
    if (step === 'landed') {
      recoil(3);
      gsap.killTweensOf(element);
      gsap.fromTo(
        element,
        { ...center, scale: scale * (still ? 1 : 1.75), opacity: 1 },
        {
          scale,
          duration: still ? 0 : 0.5,
          ease: 'elastic.out(1, 0.55)'
        }
      );
    }
  }
);

// --- the minion of an epic jumps out of its card for a moment
type Apparition = { key: number; folder: string; id: string; name: string };
/** the cards feel the blow like the camera does */
const recoil = (rank: number) => {
  if (isMotionReduced.value || !layer.value) return;
  const power = [0.4, 1, 2.6, 4][rank];
  const steps = 8;
  layer.value.animate(
    Array.from({ length: steps + 1 }, (_, i) => {
      const left = (1 - i / steps) ** 1.5 * power;
      const x = Math.cos(i * 2.4) * left * 3.5;
      const y = Math.sin(i * 3.1) * left * 3;
      return {
        transform: `translate(${x}px, ${y}px) scale(${1 + left * 0.008})`
      };
    }),
    { duration: 260 + rank * 170, easing: 'ease-out' }
  );
};
const apparition = ref<Apparition | null>(null);
const apparitionSprite =
  useTemplateRef<InstanceType<typeof PixelSprite>[]>('apparitionSprite');
let appearing: ReturnType<typeof setTimeout> | undefined;
const appear = async (card: RitualCard) => {
  const { sprite } = card.blueprint.art.default;
  if (!sprite || isMotionReduced.value) return;
  const [folder, id] = sprite.split('/');
  clearTimeout(appearing);
  apparition.value = {
    key: card.key,
    folder,
    id,
    name: card.blueprint.kind === CARD_KINDS.MINION ? 'attack' : 'active'
  };
  await nextTick();
  void apparitionSprite.value?.[0]?.play(apparition.value.name);
  appearing = setTimeout(() => {
    apparition.value = null;
  }, 1500);
};
watch(
  () => cards.value.map(card => card.isFlipped),
  (now, before) => {
    const index = now.findIndex((isFlipped, i) => isFlipped && !before?.[i]);
    const card = cards.value[index];
    if (!card) return;
    const rank = rarityRank(card.blueprint.rarity);
    if (rank < 3) recoil(rank);
    if (rank === 2) void appear(card);
  }
);
onBeforeUnmount(() => {
  clearTimeout(appearing);
  clearTimeout(preparing);
  if (elements.value) gsap.killTweensOf(elements.value);
});
</script>

<template>
  <div ref="layer" class="cards" :class="{ 'is-in-pack': isInPack }">
    <div
      v-for="(card, index) in cardsInPage"
      :key="index"
      ref="slots"
      class="card-slot"
      :class="{
        'is-waiting': phase === 'arc' && !card.isFlipped,
        'is-spotlit': legend?.index === index,
        'is-pickable': isPicking,
        [`rank-${rarityRank(card.blueprint.rarity)}`]: true
      }"
      :style="{ '--i': index, '--inverse': 1 / places[index].scale }"
    >
      <div class="float">
        <PackCardV2
          :key="card.key"
          :card="card"
          :slot-index="index"
          :is-interactive="isShowing && !legend"
          :is-reduced-motion="isMotionReduced"
          :is-dissolving="rerollingIndex === index && !card.rerolledFrom"
          @hover="audio.cues.play(PACK_SOUND_CUES.CARD_HOVER)"
        />
        <CardCracks
          v-if="legend?.index === index && legend.step === 'focus'"
          :beats="legend.beats"
          :of="BEATS.length"
        />
        <span v-if="apparition?.key === card.key" class="apparition">
          <PixelSprite
            :id="apparition.id"
            ref="apparitionSprite"
            :folder="apparition.folder"
            :size="6.5"
          />
        </span>
      </div>
      <Transition name="tag">
        <p
          v-if="
            phase === 'grid' &&
            card.isFlipped &&
            card.copies &&
            rerollingIndex !== index
          "
          class="tag"
          :class="{ 'is-new': card.isNew }"
        >
          <template v-if="card.isNew">New</template>
          <template v-else>{{ card.copies }} copies</template>
        </p>
      </Transition>
    </div>
  </div>
</template>

<style scoped lang="postcss">
.cards {
  position: absolute;
  inset: 0;
  perspective: 1400px;
  pointer-events: none;
  &.is-in-pack {
    visibility: hidden;
  }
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
  &.is-spotlit {
    z-index: 3;
  }
  &.is-pickable {
    cursor: pointer;
    transition: filter 0.2s;
    &:hover {
      filter: brightness(1.25) drop-shadow(0 0 1.2rem var(--cyan));
    }
  }
}

/* they never lie still */
.float {
  transform-style: preserve-3d;
  .is-waiting & {
    animation: float 3.4s ease-in-out calc(var(--i) * -0.43s) infinite;
  }
  .is-waiting.rank-2 & {
    animation-duration: 2.2s;
  }
  .is-waiting.rank-3 & {
    animation-duration: 1.3s;
  }
}
@keyframes float {
  50% {
    transform: translateY(-0.7rem);
  }
}

.apparition {
  position: absolute;
  left: 50%;
  top: 82%;
  scale: var(--inverse);
  transform: translateZ(70px);
  filter: drop-shadow(0 0 0.5rem #e08bff) drop-shadow(0 0 1.6rem #a63df0);
  pointer-events: none;
  animation: apparition 1.5s cubic-bezier(0.2, 1, 0.3, 1) both;
}
@keyframes apparition {
  0% {
    opacity: 0;
    transform: translateZ(70px) translateY(4rem) scale(0.2);
    filter: brightness(8);
  }
  16% {
    opacity: 1;
    transform: translateZ(70px) translateY(-1rem) scale(1.12);
    filter: brightness(3) drop-shadow(0 0 1.6rem #a63df0);
  }
  26%,
  76% {
    opacity: 1;
    transform: translateZ(70px) scale(1);
    filter: drop-shadow(0 0 0.5rem #e08bff) drop-shadow(0 0 1.6rem #a63df0);
  }
  100% {
    opacity: 0;
    transform: translateZ(70px) translateY(2rem) scale(0.3);
    filter: brightness(8);
  }
}

.tag {
  position: absolute;
  left: 50%;
  top: 100%;
  scale: var(--inverse);
  transform-origin: 50% 0;
  translate: -50%;
  margin-top: 0.35rem;
  padding: 0.1rem 0.8rem;
  font-size: 1.15rem;
  font-weight: 700;
  white-space: nowrap;
  color: var(--soft);
  background: rgb(from var(--ink) r g b / 0.72);
  &.is-new {
    color: var(--ink);
    background: linear-gradient(#fff3d1, var(--gold) 50%, #e0b268);
    font-weight: 900;
  }
}
.tag-enter-active {
  transition:
    opacity 0.3s calc(0.5s + var(--i) * 0.05s),
    transform 0.5s calc(0.5s + var(--i) * 0.05s) var(--spring);
}
.tag-leave-active {
  transition: opacity 0.2s;
}
.tag-leave-to {
  opacity: 0;
}
.tag-enter-from {
  opacity: 0;
  transform: translateY(-1rem);
}
</style>
