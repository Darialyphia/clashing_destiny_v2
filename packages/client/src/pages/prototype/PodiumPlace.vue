<script setup lang="ts">
import type { MinionBlueprint } from '@game/engine/src/card/card-blueprint';
import CardStrip from './CardStrip.vue';
import PixelLaurel from './PixelLaurel.vue';
import PixelSprite from './PixelSprite.vue';
import { minionSprite, RARITY_COLORS } from './prototypeCollection';
import type { PlayedCard } from './prototypePlayers';
import { centerOf, usePrototype } from './usePrototype';

/** A step of the podium with its card on it: minions stand there, the other cards float above. */
const { rank, played } = defineProps<{ rank: number; played: PlayedCard }>();

const { isCompact, fx, shake, playSound } = usePrototype();

const card = computed(() => played.card);
const minion = computed(() => minionSprite(card.value));
const size = computed(
  () => (rank === 1 ? 4.7 : 4) * (isCompact.value ? 0.68 : 1)
);
const colors = computed(() => RARITY_COLORS[card.value.rarity]);

// the best one comes last, and lands the hardest
const DROP_MS = [820, 520, 260][rank - 1];
const IMPACT_MS = 270;
const ground = useTemplateRef('ground');
let timeout: ReturnType<typeof setTimeout>;
onMounted(() => {
  timeout = setTimeout(() => {
    if (!ground.value) return;
    const isFirst = rank === 1;
    fx.value.burst({
      ...centerOf(ground.value),
      colors: isFirst ? ['#ffffff', '#ffd36b', '#f0d29a'] : ['#ffffff'],
      count: isFirst ? 70 : 18,
      power: isFirst ? 1.4 : 0.8,
      lift: 0.6
    });
    if (!isFirst) return;
    shake(1);
    playSound('sfx_unit_deploy');
  }, DROP_MS + IMPACT_MS);
});
onBeforeUnmount(() => clearTimeout(timeout));

const sprite = useTemplateRef<InstanceType<typeof PixelSprite>>('sprite');
let isStriking = false;
const strike = async () => {
  if (isStriking) return;
  const burst = () =>
    fx.value.burst({
      ...centerOf(ground.value!),
      colors: colors.value,
      count: 34,
      lift: 0.5
    });
  if (!sprite.value) {
    playSound('move-card');
    burst();
    return;
  }
  isStriking = true;
  const { sounds } = card.value as MinionBlueprint;
  if (sounds?.attack) playSound(sounds.attack);
  await sprite.value.play('attack', () => {
    if (sounds?.dealDamage) playSound(sounds.dealDamage);
    shake(0.6);
    burst();
  });
  isStriking = false;
};
</script>

<template>
  <li
    class="place"
    :class="`is-${['first', 'second', 'third'][rank - 1]}`"
    :style="{ '--landed': `${DROP_MS + IMPACT_MS}ms` }"
  >
    <span v-if="rank === 1" class="light" />
    <div class="step">
      <span class="top" />
      <div class="front">
        <div class="plaque px-cut">
          <span class="px-frame" />
          <strong class="rank">
            <PixelLaurel v-if="rank === 1" class="laurel" />
            <span>{{ rank }}</span>
          </strong>
          <span class="name">{{ card.name }}</span>
          <small>
            Played
            <b>{{ played.plays }}</b>
            times
          </small>
        </div>
      </div>
    </div>
    <button
      class="figure"
      :aria-label="`${card.name}: see it in action`"
      @click="strike"
    >
      <span ref="ground" class="ground" />
      <span class="landing" :style="{ animationDelay: `${DROP_MS}ms` }">
        <PixelSprite v-if="minion" :id="minion" ref="sprite" :size="size" />
        <template v-else>
          <span class="shadow" />
          <CardStrip :card="card" :size="size * 0.72" class="floating" />
        </template>
      </span>
      <template v-if="rank === 1">
        <i v-for="n in 7" :key="n" class="mote" :style="{ '--n': n }" />
      </template>
    </button>
  </li>
</template>

<style scoped lang="postcss">
/* the winner in the middle, the second on their right hand */
.place {
  /* how much each side of the top narrows towards the back: not where it meets the middle block */
  --left: 1;
  --right: 1;
  --depth: 1.9rem;
  --lit: color-mix(in srgb, var(--metal) 45%, #fff);
  --shaded: color-mix(in srgb, var(--metal) 50%, var(--ink));
  position: relative;
  height: var(--height);
}
.is-first {
  --metal: #ffc94d;
  --height: 16.6rem;
  z-index: 1;
}
.is-second {
  --metal: #b9bfdc;
  --height: 13.2rem;
  --right: 0;
  order: -1;
}
.is-third {
  --metal: #c97f48;
  --height: 11.5rem;
  --left: 0;
}

/* a block seen from slightly above: its top, a lip of metal, its front */
.step {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  transform-origin: 50% 100%;
  animation: rise 0.45s var(--spring) backwards;
  .is-first & {
    animation-delay: 0.12s;
  }
}
@keyframes rise {
  from {
    transform: scaleY(0);
  }
}
.top {
  --l: calc(var(--left) * 0.3rem);
  --r: calc(var(--right) * 0.3rem);
  position: relative;
  flex: none;
  height: var(--depth);
  background: var(--ink);
  clip-path: polygon(
    calc(var(--l) * 3) 0,
    calc(100% - var(--r) * 3) 0,
    calc(100% - var(--r) * 3) 25%,
    calc(100% - var(--r) * 2) 25%,
    calc(100% - var(--r) * 2) 50%,
    calc(100% - var(--r)) 50%,
    calc(100% - var(--r)) 75%,
    100% 75%,
    100% 100%,
    0 100%,
    0 75%,
    var(--l) 75%,
    var(--l) 50%,
    calc(var(--l) * 2) 50%,
    calc(var(--l) * 2) 25%,
    calc(var(--l) * 3) 25%
  );
  &::before {
    content: '';
    position: absolute;
    inset: 0.25rem 0.25rem 0;
    clip-path: inherit;
    background:
      radial-gradient(
        closest-side,
        color-mix(in srgb, var(--metal) 65%, transparent),
        transparent
      ),
      linear-gradient(
        color-mix(in srgb, var(--metal) 30%, var(--ink)),
        color-mix(in srgb, var(--metal) 55%, var(--ink))
      );
  }
}
.front {
  position: relative;
  flex: 1;
  min-height: 0;
  padding: 1.2rem 0.75rem 0.7rem;
  background: linear-gradient(
    color-mix(in srgb, var(--metal) 34%, var(--surface)),
    color-mix(in srgb, var(--metal) 9%, var(--surface)) 80%
  );
  box-shadow:
    0 0 0 0.25rem var(--ink),
    inset 0.25rem 0 0 rgb(from var(--lit) r g b / 0.14),
    inset -0.25rem 0 0 rgb(from var(--ink) r g b / 0.4);
  /* the lip */
  &::before {
    content: '';
    position: absolute;
    inset: 0 0 auto;
    height: 0.6rem;
    background: linear-gradient(
      var(--lit) 0.2rem,
      var(--metal) 0.2rem 0.4rem,
      var(--shaded) 0.4rem
    );
  }
  /* the middle block is in front, and in their light */
  .is-second &::after,
  .is-third &::after {
    content: '';
    position: absolute;
    inset: 0;
    background: linear-gradient(
      to left,
      rgb(from var(--ink) r g b / 0.55),
      transparent 40%
    );
  }
  .is-third &::after {
    rotate: 180deg;
  }
}
/* now and then a glint runs along the winner's lip */
.is-first .top::after {
  content: '';
  position: absolute;
  inset: 0;
  background: linear-gradient(
      100deg,
      transparent 42%,
      rgb(255 255 255 / 0.75) 48% 52%,
      transparent 58%
    )
    no-repeat 0 0 / 300% 100%;
  animation: glint 5s calc(var(--landed) + 0.6s) infinite backwards;
}
@keyframes glint {
  from {
    background-position: 100% 0;
  }
  22%,
  to {
    background-position: 0 0;
  }
}

.plaque {
  --frame-line: linear-gradient(
    color-mix(in srgb, var(--metal) 75%, var(--ink)),
    color-mix(in srgb, var(--metal) 30%, var(--ink))
  );
  --frame-fill: linear-gradient(var(--sunk), var(--surface));
  position: relative;
  z-index: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  height: 100%;
  padding: 0 0.5rem;
  text-align: center;
}
.rank {
  position: relative;
  display: grid;
  place-items: center;
  font: 900 3rem/1 var(--display);
  span {
    /* struck metal: lit above, dark below */
    background: linear-gradient(
      var(--lit) 30%,
      var(--metal) 30% 62%,
      color-mix(in srgb, var(--metal) 72%, var(--ink)) 62%
    );
    background-clip: text;
    color: transparent;
    filter: drop-shadow(0 0.18rem 0 var(--ink));
  }
  .is-first & {
    height: 5.8rem;
    font-size: 4.7rem;
  }
}
.laurel {
  position: absolute;
  inset: 0 auto;
  height: 100%;
  width: auto;
  max-width: none;
  color: var(--metal);
  filter: drop-shadow(0 0.18rem 0 var(--ink));
}
.name {
  max-width: 100%;
  margin-top: 0.3rem;
  font: 700 1.3rem/1.1 var(--display);
  text-wrap: balance;
  .is-first & {
    margin-top: 0.55rem;
    font-size: 1.55rem;
  }
}
small {
  margin-top: 0.2rem;
  font-size: 1rem;
  color: var(--soft);
}
b {
  color: var(--bone);
}

/* it comes on when the winner lands */
.light {
  position: absolute;
  left: 50%;
  bottom: calc(100% - var(--depth) * 0.7);
  width: 15rem;
  height: 23rem;
  translate: -50%;
  pointer-events: none;
  background: linear-gradient(
    transparent,
    rgb(from var(--metal) r g b / 0.16) 35%,
    rgb(from var(--metal) r g b / 0.5)
  );
  clip-path: polygon(36% 0, 64% 0, 100% 100%, 0 100%);
  mask: linear-gradient(to right, transparent, #000 30% 70%, transparent);
  animation: light-up 0.5s var(--landed) backwards;
}
@keyframes light-up {
  0%,
  30% {
    opacity: 0;
  }
  15%,
  50% {
    opacity: 1.5;
    filter: brightness(2);
  }
}

.figure {
  position: absolute;
  z-index: 1;
  inset: auto 0 calc(100% - var(--depth) * 0.55);
  height: 15rem;
  padding: 0;
}
.ground,
.landing {
  position: absolute;
  left: 50%;
  bottom: 0;
}
.landing {
  transform-origin: 50% 100%;
  transition: filter 0.2s;
  animation: land 0.6s backwards;
  .place:hover & {
    filter: brightness(1.15) drop-shadow(0 0 0.7rem var(--metal));
  }
}
@keyframes land {
  0% {
    transform: translateY(-46rem) scale(0.7, 1.5);
    animation-timing-function: cubic-bezier(0.6, 0, 1, 0.8);
  }
  45% {
    transform: scale(0.85, 1.2);
  }
  54% {
    transform: scale(1.3, 0.7);
    animation-timing-function: ease-out;
  }
  76% {
    transform: scale(0.95, 1.07);
  }
  100% {
    transform: none;
  }
}
.floating {
  position: absolute;
  bottom: 1.4rem;
  width: 11rem;
  height: 11rem;
  translate: -50%;
  animation: float 3.2s ease-in-out infinite;
}
@keyframes float {
  50% {
    transform: translateY(-0.7rem);
  }
}
.shadow {
  position: absolute;
  width: 8rem;
  height: 1.3rem;
  translate: -50% -50%;
  background: radial-gradient(
    closest-side,
    rgb(from var(--ink) r g b / 0.75),
    transparent
  );
  animation: shrink 3.2s ease-in-out infinite;
}
@keyframes shrink {
  50% {
    transform: scale(0.8);
    opacity: 0.7;
  }
}

/* specks of gold rising in the light */
.mote {
  position: absolute;
  left: calc(12% + mod(var(--n) * 37, 76) * 1%);
  bottom: 0;
  width: 0.3rem;
  aspect-ratio: 1;
  background: var(--metal);
  opacity: 0;
  pointer-events: none;
  animation: mote 3.6s calc(var(--landed) + var(--n) * 0.52s) linear infinite;
}
@keyframes mote {
  15% {
    opacity: 1;
  }
  to {
    transform: translateY(-15rem);
    opacity: 0;
  }
}

.is-compact {
  .place {
    --depth: 1.6rem;
  }
  .is-first {
    --height: 14rem;
  }
  .is-second {
    --height: 11.2rem;
  }
  .is-third {
    --height: 9.8rem;
  }
  .front {
    padding: 0.95rem 0.45rem 0.4rem;
  }
  .plaque {
    padding: 0 0.3rem;
  }
  .rank {
    font-size: 2.3rem;
  }
  .is-first .rank {
    height: 4.4rem;
    font-size: 3.4rem;
  }
  .name {
    font-size: 1.25rem;
  }
  .is-first .name {
    font-size: 1.4rem;
  }
  .light {
    width: 11rem;
    height: 16rem;
  }
  .figure {
    height: 11rem;
  }
  .floating {
    width: 8rem;
    height: 8rem;
  }
}
</style>
