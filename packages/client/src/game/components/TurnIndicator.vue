<script setup lang="ts">
import { FX_EVENTS } from '@game/engine/src/client/controllers/fx-controller';
import { useFxEvent, useGameState } from '../composables/useGameClient';
import { useSoundEffect } from '@/shared/composables/useSoundEffect';
import gsap from 'gsap';

const MOTE_COUNT = 18;
// how long the banner stays fully shown
const HOLD_UNTIL = 1.25;

const turn = ref<string | null>(null);
const isFinalTurn = ref(false);
const state = useGameState();
const turnStartSound = useSoundEffect('turn-start');

const backdropEl = useTemplateRef('backdrop');
const bandEl = useTemplateRef('band');
const shineEl = useTemplateRef('shine');
const edgeEls = useTemplateRef<HTMLElement[]>('edges');
const titleEl = useTemplateRef('title');
const moteEls = useTemplateRef<HTMLElement[]>('motes');

const isMotionReduced = () =>
  window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

const playReduced = (tl: gsap.core.Timeline) => {
  const els = [backdropEl.value, bandEl.value, titleEl.value];
  tl.fromTo(els, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.3 }, 0);
  tl.to(els, { autoAlpha: 0, duration: 0.3 }, HOLD_UNTIL);
};

const playFull = (tl: gsap.core.Timeline) => {
  const edges = edgeEls.value ?? [];
  const motes = moteEls.value ?? [];

  // the screen darkens and a band of light tears open across it
  tl.fromTo(
    backdropEl.value,
    { autoAlpha: 0 },
    { autoAlpha: 1, duration: 0.3, ease: 'power2.out' },
    0
  );
  tl.fromTo(
    bandEl.value,
    { scaleY: 0, autoAlpha: 1 },
    { scaleY: 1, duration: 0.4, ease: 'expo.out' },
    0
  );
  tl.fromTo(
    edges,
    { scaleX: 0, autoAlpha: 1 },
    { scaleX: 1, duration: 0.6, ease: 'expo.out' },
    0.05
  );

  // the title slams down into it...
  tl.fromTo(
    titleEl.value,
    {
      scale: 2.4,
      autoAlpha: 0,
      letterSpacing: '0.6em',
      filter: 'blur(12px) brightness(1)'
    },
    {
      scale: 1,
      autoAlpha: 1,
      letterSpacing: '0.2em',
      filter: 'blur(0px) brightness(1)',
      duration: 0.35,
      ease: 'power4.in'
    },
    0.1
  );
  tl.addLabel('slam', 0.45);
  // ...flares on impact and knocks the band
  tl.fromTo(
    titleEl.value,
    { filter: 'blur(0px) brightness(2.2)' },
    { filter: 'blur(0px) brightness(1)', duration: 0.5, ease: 'power2.out' },
    'slam'
  );
  tl.fromTo(
    bandEl.value,
    { scaleY: 1.18 },
    { scaleY: 1, duration: 0.5, ease: 'elastic.out(1, 0.4)' },
    'slam'
  );

  // a glint runs along the band
  tl.fromTo(
    shineEl.value,
    { xPercent: -150 },
    { xPercent: 450, duration: 0.8, ease: 'power2.inOut' },
    'slam'
  );

  // embers blown out of the impact along the band
  motes.forEach(mote => {
    const side = Math.random() < 0.5 ? -1 : 1;
    tl.fromTo(
      mote,
      {
        x: gsap.utils.random(-120, 120),
        y: gsap.utils.random(-30, 30),
        scale: gsap.utils.random(0.6, 1.4),
        autoAlpha: 1
      },
      {
        x: `+=${side * gsap.utils.random(200, 520)}`,
        y: `+=${gsap.utils.random(-70, 30)}`,
        scale: 0,
        autoAlpha: 0,
        duration: gsap.utils.random(0.7, 1.2),
        ease: 'power2.out',
        immediateRender: false
      },
      `slam+=${gsap.utils.random(0, 0.15)}`
    );
  });

  // and it all closes back up
  tl.to(
    titleEl.value,
    {
      scale: 0.92,
      y: -8,
      autoAlpha: 0,
      duration: 0.3,
      ease: 'power2.in'
    },
    HOLD_UNTIL
  );
  tl.to(
    edges,
    { scaleX: 0, duration: 0.35, ease: 'power3.in' },
    HOLD_UNTIL + 0.05
  );
  tl.to(
    bandEl.value,
    { scaleY: 0, duration: 0.35, ease: 'power3.in' },
    HOLD_UNTIL + 0.05
  );
  tl.to(backdropEl.value, { autoAlpha: 0, duration: 0.4 }, HOLD_UNTIL);
};

// the game may be left mid-banner: the fx queue must not wait for it
let stopBanner: (() => void) | null = null;
onUnmounted(() => stopBanner?.());

useFxEvent(FX_EVENTS.TURN_START, async event => {
  turnStartSound.value?.play();
  isFinalTurn.value = event.turnCount + 1 === state.value.config.MAX_TURNS;
  turn.value = isFinalTurn.value ? `Final Turn` : `Turn ${event.turnCount + 1}`;
  await nextTick();

  await new Promise<void>(resolve => {
    stopBanner = () => {
      tl.kill();
      resolve();
    };
    const tl = gsap.timeline({ onComplete: stopBanner });
    if (isMotionReduced()) {
      playReduced(tl);
    } else {
      playFull(tl);
    }
  });
  stopBanner = null;
  turn.value = null;
});
</script>

<template>
  <div v-if="turn" class="turn-banner" :class="{ final: isFinalTurn }">
    <div ref="backdrop" class="backdrop" />
    <div ref="band" class="band">
      <div ref="shine" class="shine" />
    </div>
    <div
      v-for="side in ['top', 'bottom']"
      :key="side"
      ref="edges"
      class="edge"
      :class="side"
    />
    <div class="motes">
      <span v-for="i in MOTE_COUNT" :key="i" ref="motes" class="mote" />
    </div>
    <div class="title-glow">
      <div ref="title" class="title dual-text" :data-text="turn">
        {{ turn }}
      </div>
    </div>
  </div>
</template>

<style scoped lang="postcss">
.turn-banner {
  --band-height: 150px;
  --band-color: 25 16 10;
  --edge-color: #dec7a6;
  --edge-glow: rgba(255, 215, 0, 0.6);
  --mote-color: #ffe08a;

  position: fixed;
  inset: 0;
  display: grid;
  place-items: center;
  z-index: 1000;
  pointer-events: none;
  overflow: hidden;
  font-family:
    Cinzel Decorative,
    serif;

  > * {
    grid-area: 1 / 1;
  }

  &.final {
    --band-color: 60 10 8;
    --edge-color: #ffb270;
    --edge-glow: rgba(255, 90, 30, 0.8);
    --mote-color: #ff9a3c;
  }
}

.backdrop {
  position: fixed;
  inset: 0;
  background: radial-gradient(
    ellipse at center,
    rgba(0, 0, 0, 0.45),
    rgba(0, 0, 0, 0.8)
  );
  backdrop-filter: blur(3px);
  opacity: 0;
  visibility: hidden;
}

.band {
  width: 100%;
  height: var(--band-height);
  overflow: hidden;
  position: relative;
  background: linear-gradient(
    90deg,
    transparent,
    rgb(var(--band-color) / 0.9) 20%,
    rgb(var(--band-color) / 0.97) 50%,
    rgb(var(--band-color) / 0.9) 80%,
    transparent
  );
  opacity: 0;
  visibility: hidden;
}

.shine {
  position: absolute;
  top: 0;
  bottom: 0;
  left: 0;
  width: 25%;
  background: linear-gradient(
    100deg,
    transparent 20%,
    rgba(255, 240, 200, 0.18) 45%,
    rgba(255, 250, 230, 0.35) 50%,
    rgba(255, 240, 200, 0.18) 55%,
    transparent 80%
  );
  transform: translateX(-150%);
}

.edge {
  width: 70%;
  height: 3px;
  background: linear-gradient(
    90deg,
    transparent 0%,
    var(--edge-color) 15%,
    white 50%,
    var(--edge-color) 85%,
    transparent 100%
  );
  box-shadow: 0 0 12px var(--edge-glow);
  opacity: 0;
  visibility: hidden;

  &.top {
    translate: 0 calc(var(--band-height) / -2);
  }
  &.bottom {
    translate: 0 calc(var(--band-height) / 2);
  }
}

.motes {
  width: 0;
  height: 0;
  position: relative;
}

.mote {
  position: absolute;
  width: 5px;
  height: 5px;
  margin: -2.5px 0 0 -2.5px;
  background: var(--mote-color);
  box-shadow: 0 0 8px 2px var(--mote-color);
  opacity: 0;
  visibility: hidden;
}

.title-glow {
  filter: drop-shadow(0 0 18px var(--edge-glow));
}

.title {
  --pixel-scale: 1;
  --dual-text-stroke: 5px;
  font-size: 4rem;
  font-weight: bold;
  text-transform: uppercase;
  letter-spacing: 0.2em;
  white-space: nowrap;
  opacity: 0;
  visibility: hidden;

  .final & {
    --top-color: #ffe9b0;
    --bottom-color: #ff8a3c;
  }
}
</style>
