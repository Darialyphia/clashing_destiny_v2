<script setup lang="ts">
import PixelSprite from '../components/PixelSprite.vue';
import { centerOf, useStage } from '../composables/useStage';
import { soundsOf, type Fighters } from './fighters';

/**
 * The two players meet while the board loads behind them, then it opens on it.
 * It is over the board: its size follows `--rem`, not the font size of the page.
 */
const { fighters, isReady, statusText } = defineProps<{
  fighters: Fighters;
  /** the board can be seen */
  isReady: boolean;
  /** what the game waits for */
  statusText?: string;
}>();
const emit = defineEmits<{ opened: [] }>();

const { fx, shake, playSound, isMotionReduced } = useStage();

const RUN_MS = 850;
/** the sprites may still be loading */
const LONGEST_SWING_MS = 1200;
const HOLD_MS = 900;
const OPENING_MS = 560;

// they run in, strike together, and the blow stamps the VS
const step = ref<'running' | 'striking' | 'struck'>('running');
const isSeen = ref(false);
const isOpening = ref(false);
const left = useTemplateRef('left');
const right = useTemplateRef('right');
const middle = useTemplateRef('middle');

const timers: ReturnType<typeof setTimeout>[] = [];
const wait = (ms: number) =>
  new Promise<void>(resolve => {
    timers.push(setTimeout(resolve, ms));
  });
let frame = 0;
const nextFrame = () =>
  new Promise<number>(resolve => {
    frame = requestAnimationFrame(resolve);
  });
onBeforeUnmount(() => {
  timers.forEach(clearTimeout);
  cancelAnimationFrame(frame);
});

const say = (sound: string | undefined) => sound && playSound(sound);
const strike = () => {
  step.value = 'striking';
  say(soundsOf(fighters[0])?.attack);
  void right.value?.play('attack');
  return new Promise<void>(resolve => {
    void left.value?.play('attack', resolve);
    void wait(LONGEST_SWING_MS).then(resolve);
  });
};
onMounted(async () => {
  playSound('sfx_ui_yourturn');
  if (!isMotionReduced.value) {
    await wait(RUN_MS);
    await strike();
    say(soundsOf(fighters[1])?.dealDamage);
    playSound('sfx_ui_explosion');
    shake(2.4);
    fx.value.burst({
      ...centerOf(middle.value!),
      colors: ['#ffffff', fighters[0].accent, fighters[1].accent],
      count: 160,
      power: 2.6,
      lift: 0.15
    });
  }
  step.value = 'struck';
  await wait(HOLD_MS);
  isSeen.value = true;
});

watch(
  () => isReady && isSeen.value,
  async canOpen => {
    if (!canOpen || isOpening.value) return;
    // the board appears in the same tick as it gets ready: once it is painted, this opens smoothly
    await nextFrame();
    await nextFrame();
    isOpening.value = true;
    await wait(isMotionReduced.value ? 0 : OPENING_MS);
    emit('opened');
  }
);
</script>

<template>
  <div
    class="match-found"
    :class="[`is-${step}`, { 'is-opening': isOpening }]"
    role="status"
    :style="{ '--left': fighters[0].accent, '--right': fighters[1].accent }"
  >
    <i class="side left-side" />
    <i class="side right-side" />
    <i class="lines" />

    <div class="fighter left-fighter">
      <PixelSprite
        :id="fighters[0].champion"
        ref="left"
        :size="9"
        :loop="step === 'running' ? 'run' : 'breathing'"
      />
    </div>
    <div class="fighter right-fighter">
      <PixelSprite
        :id="fighters[1].champion"
        ref="right"
        :size="9"
        is-flipped
        :loop="step === 'running' ? 'run' : 'breathing'"
      />
    </div>

    <div class="name left-name">
      <strong>{{ fighters[0].name }}</strong>
      <span>{{ fighters[0].faction }}</span>
    </div>
    <div class="name right-name">
      <strong>{{ fighters[1].name }}</strong>
      <span>{{ fighters[1].faction }}</span>
    </div>

    <span ref="middle" class="middle" />
    <strong v-if="step === 'struck'" class="versus" aria-label="versus">
      VS
    </strong>
    <i v-if="step === 'struck'" class="flash" />

    <p v-if="statusText && isSeen && !isReady" class="status">
      {{ statusText }}
    </p>
  </div>
</template>

<style scoped lang="postcss">
.match-found {
  position: absolute;
  inset: 0;
  overflow: hidden;
  background: var(--ink);
  animation: appear 0.12s;
}
@keyframes appear {
  from {
    opacity: 0;
  }
}

/* two halves slam together along a slanted cut */
.side {
  position: absolute;
  inset: 0;
  /* wide enough to hide the black edges of the images */
  background-size: max(112vw, 112dvh * 16 / 9) auto;
  background-position: center;
  background-blend-mode: hard-light, normal;
}
.left-side {
  clip-path: polygon(0 0, 57% 0, 43% 100%, 0 100%);
  background-image:
    linear-gradient(
      90deg,
      color-mix(in srgb, var(--left) 60%, var(--ink)),
      rgb(from var(--ink) r g b / 0.7)
    ),
    url('@/assets/backgrounds/ranked.jpg');
  animation: from-left 0.45s cubic-bezier(0.2, 1, 0.3, 1);
}
.right-side {
  clip-path: polygon(57.4% 0, 100% 0, 100% 100%, 43.4% 100%);
  background-image:
    linear-gradient(
      -90deg,
      color-mix(in srgb, var(--right) 60%, var(--ink)),
      rgb(from var(--ink) r g b / 0.7)
    ),
    url('@/assets/backgrounds/lobbies.jpg');
  animation: from-right 0.45s cubic-bezier(0.2, 1, 0.3, 1);
}
@keyframes from-left {
  from {
    transform: translateX(-60%);
  }
}
@keyframes from-right {
  from {
    transform: translateX(60%);
  }
}
.lines {
  position: absolute;
  inset: 0;
  background: repeating-linear-gradient(
    0deg,
    #fff0 0 calc(3.4 * var(--rem)),
    #ffffff1c calc(3.4 * var(--rem)) calc(3.7 * var(--rem)),
    #fff0 calc(3.7 * var(--rem)) calc(8.2 * var(--rem))
  );
  mask: linear-gradient(90deg, #000, #0000 35% 65%, #000);
  .is-struck & {
    opacity: 0;
    transition: opacity 0.4s;
  }
}

.fighter {
  position: absolute;
  bottom: 31%;
}
.left-fighter {
  left: 33%;
  animation: run-left 0.85s cubic-bezier(0.25, 0.6, 0.5, 1);
}
.right-fighter {
  left: 67%;
  animation: run-right 0.85s cubic-bezier(0.25, 0.6, 0.5, 1);
}
@keyframes run-left {
  from {
    left: -20%;
  }
}
@keyframes run-right {
  from {
    left: 120%;
  }
}

.name {
  position: absolute;
  bottom: 13%;
  strong {
    display: block;
    font: 800 calc(4.4 * var(--rem)) / 1 var(--display);
    text-shadow: 0 calc(0.25 * var(--rem)) 0 var(--ink);
  }
  span {
    font-size: calc(1.5 * var(--rem));
    font-weight: 700;
    text-transform: capitalize;
  }
  animation: v2-in 0.7s var(--spring) backwards 0.3s;
}
.left-name {
  left: calc(6 * var(--rem));
  --from: calc(-10 * var(--rem)) 0;
  span {
    color: var(--left);
  }
}
.right-name {
  right: calc(6 * var(--rem));
  text-align: right;
  --from: calc(10 * var(--rem)) 0;
  span {
    color: var(--right);
  }
}

.middle {
  position: absolute;
  left: 50%;
  top: 48%;
}
.versus {
  position: absolute;
  left: 50%;
  top: 26%;
  translate: -50% -50%;
  font: 900 calc(15 * var(--rem)) / 1 var(--display);
  text-shadow:
    0 calc(0.6 * var(--rem)) 0 var(--ink),
    0 0 calc(4 * var(--rem)) #ffffff99;
  animation: stamp 0.45s cubic-bezier(0.2, 1.4, 0.4, 1);
}
@keyframes stamp {
  from {
    scale: 5;
    opacity: 0;
    rotate: -14deg;
  }
}
.flash {
  position: absolute;
  inset: 0;
  background: white;
  opacity: 0;
  pointer-events: none;
  animation: flash 0.5s ease-out;
}
@keyframes flash {
  from {
    opacity: 0.9;
  }
}

.status {
  position: absolute;
  left: 50%;
  bottom: calc(3 * var(--rem));
  translate: -50%;
  margin: 0;
  padding: calc(0.4 * var(--rem)) calc(1.4 * var(--rem));
  font-size: calc(1.35 * var(--rem));
  font-weight: 700;
  background: rgb(from var(--ink) r g b / 0.75);
  animation: v2-in 0.5s var(--spring) backwards;
}

/* the halves open on the board, each with the one who stands on it */
.side,
.fighter,
.name {
  transition: transform 0.55s cubic-bezier(0.6, 0, 0.9, 0.4);
}
.versus {
  transition:
    transform 0.4s ease-in,
    opacity 0.4s ease-in;
}
.is-opening {
  pointer-events: none;
  background: transparent;
  :is(.left-side, .left-fighter, .left-name) {
    transform: translateX(-65vw);
  }
  :is(.right-side, .right-fighter, .right-name) {
    transform: translateX(65vw);
  }
  .versus {
    transform: scale(1.8);
    opacity: 0;
  }
  .lines,
  .status {
    opacity: 0;
  }
}
</style>
