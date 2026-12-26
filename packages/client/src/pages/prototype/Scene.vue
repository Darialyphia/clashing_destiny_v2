<script setup lang="ts">
import { useMouse, useRafFn, useWindowSize } from '@vueuse/core';
import { assets } from '@/assets';
import { CARDS_DICTIONARY } from '@game/engine/src/card/sets';
import type { MinionBlueprint } from '@game/engine/src/card/card-blueprint';
import { usePrototype, centerOf } from './usePrototype';
import Petals from './Petals.vue';
import PixelSprite from './PixelSprite.vue';

const {
  section,
  isChoosingMode,
  matchStatus,
  mode,
  deck,
  fx,
  shake,
  playSound,
  isMotionReduced
} = usePrototype();

// Where the camera looks: changing section moves it, the place itself never goes away
type View = { zoom: number; origin: string; shade: number };
const VIEWS: Record<string, View> = {
  home: { zoom: 1, origin: '50% 70%', shade: 0 },
  searching: { zoom: 1.16, origin: '50% 72%', shade: 0.15 },
  modes: { zoom: 1.5, origin: '50% 72%', shade: 0.78 },
  collection: { zoom: 1.75, origin: '42% 12%', shade: 0.8 },
  learn: { zoom: 1.45, origin: '50% 100%', shade: 0.66 },
  shop: { zoom: 1.9, origin: '50% 55%', shade: 0.6 },
  // the foot of the tree, left of the opened gifts
  gifts: { zoom: 1.35, origin: '64% 107%', shade: 0.25 },
  lobbies: { zoom: 1.9, origin: '50% 90%', shade: 0.6 },
  setup: { zoom: 1.9, origin: '50% 72%', shade: 0.6 },
  packs: { zoom: 1.9, origin: '50% 55%', shade: 1 },
  // the clearing at the left, where the player's champion stands
  profile: { zoom: 1.7, origin: '0% 78%', shade: 0.45 }
};
const view = computed(() => {
  if (isChoosingMode.value) return VIEWS.modes;
  if (section.value === 'home' && matchStatus.value === 'searching') {
    return VIEWS.searching;
  }
  return VIEWS[section.value];
});
const isShop = computed(
  () => section.value === 'shop' && !isChoosingMode.value
);
const isLobby = computed(
  () => section.value === 'lobbies' && !isChoosingMode.value
);
const isSetup = computed(
  () => section.value === 'setup' && !isChoosingMode.value
);
const isChampionActive = computed(
  () => section.value === 'home' && !isChoosingMode.value
);

// --- parallax
const { x, y } = useMouse({ type: 'client' });
const { width, height } = useWindowSize();
const world = useTemplateRef('world');
const pan = { x: 0, y: 0 };
useRafFn(({ delta }) => {
  if (!world.value || isMotionReduced.value) return;
  const smoothing = 1 - Math.exp(-0.004 * delta);
  const hasMouse = x.value !== 0 || y.value !== 0;
  const targetX = hasMouse ? x.value / width.value - 0.5 : 0;
  const targetY = hasMouse ? y.value / height.value - 0.5 : 0;
  pan.x += (targetX - pan.x) * smoothing;
  pan.y += (targetY - pan.y) * smoothing;
  world.value.style.setProperty('--pan-x', pan.x.toFixed(4));
  world.value.style.setProperty('--pan-y', pan.y.toFixed(4));
});

// --- champion
const champion = useTemplateRef<InstanceType<typeof PixelSprite>[]>('champion');
const spot = useTemplateRef('spot');
const petals = useTemplateRef('petals');
const isStriking = ref(false);
const sounds = computed(
  () => (CARDS_DICTIONARY[deck.value.coverId] as MinionBlueprint).sounds
);

const strike = async () => {
  const sprite = champion.value?.[0];
  if (!sprite || isStriking.value) return;
  isStriking.value = true;
  if (sounds.value?.attack) playSound(sounds.value.attack);
  await sprite.play('attack', () => {
    if (sounds.value?.dealDamage) playSound(sounds.value.dealDamage);
    shake(0.8);
    petals.value?.gust(1);
    const { x, y } = centerOf(spot.value!);
    fx.value.burst({
      x: x + width.value * 0.05,
      y,
      colors: ['#ffffff', deck.value.accent, '#f8c7d2'],
      count: 34
    });
  });
  isStriking.value = false;
};

// the new champion drops in: everything happens when it touches the ground
const LANDING_MS = 260;
watch(
  () => deck.value.id,
  () => {
    isStriking.value = false;
    if (!isChampionActive.value) return;
    setTimeout(() => {
      if (!spot.value) return;
      const rect = spot.value.getBoundingClientRect();
      fx.value.burst({
        x: rect.left + rect.width / 2,
        y: rect.bottom,
        colors: [deck.value.accent, '#ffffff', '#d9d3b0'],
        count: 40,
        lift: 0.5
      });
      petals.value?.gust(0.5);
      shake(0.7);
      playSound('sfx_unit_deploy');
    }, LANDING_MS);
  }
);

defineExpose({ gust: (power: number) => petals.value?.gust(power) });
</script>

<template>
  <div
    class="scene"
    :style="{
      '--zoom': view.zoom,
      '--origin': view.origin,
      '--shade': view.shade,
      '--accent': deck.accent
    }"
  >
    <div ref="world" class="world">
      <div class="layer" style="--depth: 0.35; --pan: 6">
        <i class="back" />
      </div>
      <div class="layer" style="--depth: 0.45; --pan: 10">
        <i class="clouds" />
      </div>
      <div class="layer" style="--depth: 1; --pan: 22">
        <i class="middle" />
        <button
          ref="spot"
          class="champion-spot"
          :disabled="!isChampionActive"
          :aria-label="`Strike with ${deck.name}'s champion`"
          @click="strike"
        >
          <i class="aura" />
          <Transition name="champion">
            <span :key="`${deck.id}-${deck.champion}`" class="champion">
              <PixelSprite
                :ref="'champion'"
                v-for="id in [deck.champion]"
                :key="id"
                :id="id"
                :size="5.5"
                :loop="matchStatus === 'searching' ? 'run' : 'breathing'"
              />
            </span>
          </Transition>
        </button>
      </div>
      <div class="layer" style="--depth: 1.5; --pan: 60">
        <i class="front" />
      </div>
      <i class="light" />
      <i class="rays" />
    </div>
    <Petals
      ref="petals"
      class="petals"
      :class="{ 'is-hidden': isShop || isLobby || isSetup }"
    />
    <div class="shop place" :class="{ 'is-visible': isShop }" />
    <div class="lobby place" :class="{ 'is-visible': isLobby }"><i /></div>
    <div
      class="arena place"
      :class="{ 'is-visible': isSetup }"
      :style="{ backgroundImage: assets[mode.background].css }"
    />
    <i class="shade" />
    <i class="vignette" />
  </div>
</template>

<style scoped lang="postcss">
.scene {
  --travel: 1.1s cubic-bezier(0.3, 0.9, 0.25, 1);
  position: absolute;
  inset: 0;
  overflow: hidden;
  background: #474a8d;
  /* only the champion can be clicked, through the light and the shade */
  pointer-events: none;
}

/* covers the window at the background's ratio, so that the champion stays on its spot */
.world {
  position: absolute;
  top: 50%;
  left: 50%;
  width: max(100vw, 100dvh * 16 / 9);
  aspect-ratio: 16 / 9;
  translate: -50% -50%;
}

.layer {
  position: absolute;
  inset: 0;
  transform-origin: var(--origin);
  /* what is close grows more than what is far */
  transform: scale(calc(1 + (var(--zoom) - 1) * var(--depth)));
  transition:
    transform var(--travel),
    transform-origin var(--travel);
  pointer-events: none;
  > * {
    translate: calc(var(--pan-x, 0) * var(--pan) * -1px)
      calc(var(--pan-y, 0) * var(--pan) * -0.35px);
  }
  > i {
    position: absolute;
    inset: -1% 0;
    background-size: cover;
    background-position: center;
  }
}

.back {
  background-image: url('@/assets/backgrounds/main-menu-back.png');
}
.layer > .clouds {
  background-image: url('@/assets/backgrounds/main-menu-clouds.png');
  background-size: 50% auto;
  background-repeat: repeat-x;
  width: 200%;
  animation: clouds 150s linear infinite;
}
@keyframes clouds {
  to {
    background-position-x: 200%;
  }
}
.middle {
  background-image: url('@/assets/backgrounds/main-menu-middle.png');
}
.layer > .front {
  inset: -1% -5%;
  background-image: url('@/assets/backgrounds/main-menu-front.png');
}

.light {
  position: absolute;
  inset: 0;
  background: url('@/assets/backgrounds/main-menu-fx.png') center / cover;
  mix-blend-mode: multiply;
  opacity: calc(1 - var(--shade));
  transition: opacity var(--travel);
}
.rays {
  position: absolute;
  inset: -20% -10%;
  background: repeating-linear-gradient(
    118deg,
    #fff3d600 0 9%,
    #fff3d640 13% 15%,
    #fff3d600 20% 27%
  );
  mix-blend-mode: soft-light;
  mask: linear-gradient(#000, #0000 78%);
  animation: rays 9s ease-in-out infinite alternate;
}
@keyframes rays {
  from {
    opacity: 0.35;
    transform: translateX(-3%);
  }
  to {
    opacity: 1;
    transform: translateX(3%);
  }
}

.champion-spot {
  position: absolute;
  left: 50%;
  bottom: 17.5%;
  width: 14rem;
  height: 18rem;
  margin-left: -7rem;
  pointer-events: auto;
  transition: opacity 0.35s;
  /* gone when the camera moves elsewhere: it would stand behind the text */
  &:disabled {
    pointer-events: none;
    opacity: 0;
  }
}
.champion {
  position: absolute;
  left: 50%;
  bottom: 0;
  width: 0;
  height: 0;
  transform-origin: 50% 100%;
  transition: filter 0.2s;
  .champion-spot:hover & {
    filter: brightness(1.15) drop-shadow(0 0 0.8rem var(--accent));
  }
}
.aura {
  position: absolute;
  left: 50%;
  bottom: -1.6rem;
  width: 20rem;
  height: 5rem;
  translate: -50%;
  border-radius: 50%;
  background: radial-gradient(closest-side, var(--accent), #0000);
  mix-blend-mode: screen;
  opacity: 0.4;
  transition:
    opacity 0.3s,
    scale 0.5s var(--spring);
  .champion-spot:hover & {
    opacity: 0.85;
    scale: 1.25;
  }
}

.champion-enter-active {
  animation: land 0.62s linear;
}
.champion-leave-active {
  animation: vanish 0.2s ease-in forwards;
}
@keyframes land {
  0% {
    transform: translateY(-46rem) scale(0.7, 1.5);
    filter: brightness(4);
    animation-timing-function: cubic-bezier(0.6, 0, 1, 0.8);
  }
  42% {
    transform: scale(0.85, 1.2);
    filter: brightness(2.5);
  }
  52% {
    transform: scale(1.35, 0.66);
    filter: brightness(1.6);
    animation-timing-function: ease-out;
  }
  72% {
    transform: scale(0.94, 1.08);
    filter: none;
  }
  100% {
    transform: none;
  }
}
@keyframes vanish {
  to {
    transform: translateY(-3rem) scale(0.1, 1.8);
    filter: brightness(5);
    opacity: 0;
  }
}

.petals {
  transition: opacity 0.4s;
  &.is-hidden {
    opacity: 0;
  }
}

.shop {
  position: absolute;
  top: 50%;
  left: 50%;
  width: max(100vw, 100dvh * 16 / 9);
  aspect-ratio: 16 / 9;
  translate: -50% -50%;
  background: url('@/assets/backgrounds/shop.webp') center / cover;
  opacity: 0;
  /* zooms on the portal and brings it left of the edge: ShopSection.vue puts the product in it */
  transform-origin: 58.2% 50%;
  transform: translate(4.8%, 0) scale(1.05);
  transition:
    opacity 0.5s,
    transform var(--travel);
  &.is-visible {
    opacity: 1;
    transform: translate(4.8%, 0) scale(1.3);
  }
}

/* its glowing pool is where the players of a lobby stand: LobbySection.vue uses the same point */
.lobby {
  position: absolute;
  left: 53%;
  top: 62%;
  width: calc(1.16 * max(100vw, 100dvh * 16 / 9));
  aspect-ratio: 736 / 1308;
  background: url('@/assets/backgrounds/lobbies.jpg') center / cover;
  image-rendering: pixelated;
  opacity: 0;
  filter: brightness(0.5) saturate(0.85);
  translate: -51% -79.1%;
  transform-origin: 51% 79.1%;
  transform: scale(0.88);
  transition:
    opacity 0.5s,
    transform var(--travel);
  &.is-visible {
    opacity: 1;
    transform: none;
  }
  /* the water breathes */
  > i {
    position: absolute;
    left: 51%;
    top: 79.1%;
    width: 60%;
    aspect-ratio: 2.4;
    translate: -50% -50%;
    background: radial-gradient(closest-side, #45e6f573, #45e6f500);
    mix-blend-mode: screen;
    animation: rays 4s ease-in-out infinite alternate;
  }
}

/* the place of the chosen mode, behind the two champions of SetupSection.vue */
.arena {
  position: absolute;
  inset: 0;
  background-size: cover;
  background-position: center;
  opacity: 0;
  filter: brightness(0.5) saturate(0.85);
  transform: scale(1.02);
  transition:
    opacity 0.5s,
    transform var(--travel);
  &.is-visible {
    opacity: 1;
    /* some of the images have a frame */
    transform: scale(1.12);
  }
}

.shade {
  position: absolute;
  inset: 0;
  background: radial-gradient(var(--raised), var(--ink) 85%);
  opacity: var(--shade);
  transition: opacity var(--travel);
  .place.is-visible ~ & {
    opacity: 0;
  }
}
.vignette {
  position: absolute;
  inset: 0;
  background:
    linear-gradient(
      rgb(from var(--ink) r g b / 0.85),
      rgb(from var(--ink) r g b / 0) 9rem
    ),
    linear-gradient(
      90deg,
      rgb(from var(--ink) r g b / 0.6),
      rgb(from var(--ink) r g b / 0) 34%,
      rgb(from var(--ink) r g b / 0) 70%,
      rgb(from var(--ink) r g b / 0.6)
    ),
    linear-gradient(
      0deg,
      rgb(from var(--ink) r g b / 0.9),
      rgb(from var(--ink) r g b / 0) 20rem
    );
  pointer-events: none;
}
</style>
