<script setup lang="ts">
import gsap from 'gsap';
import { usePreferredReducedMotion } from '@vueuse/core';

/**
 * A minion summoned by an effect rises out of a magic circle drawn on its space,
 * unlike a played one, which drops on it from above (see BoardCardPlayFX).
 */
const MOTE_COUNT = 12;
const GLOW_COLOR = '255, 212, 59';
const RISE_START = 0.12;
const RISE_DURATION = 0.33;
// the fx queue moves on before the circle is gone, so several summons in a row overlap
const RESOLVE_AT = 0.4;

const circleEl = useTemplateRef('circle');
const pillarEl = useTemplateRef('pillar');
const flashEl = useTemplateRef('flash');
const moteEls = useTemplateRef<HTMLElement[]>('motes');

const reducedMotion = usePreferredReducedMotion();

let timeline: gsap.core.Timeline | undefined;
// a killed timeline never reaches its end: whoever waits for it must still move on
let finish: (() => void) | undefined;

const play = (card: HTMLElement) => {
  timeline?.kill();
  finish?.();

  return new Promise<void>(resolve => {
    const resetCard = () => {
      card.style.transition = '';
      gsap.set(card, { clearProps: 'transform,filter,opacity,visibility' });
    };
    finish = () => {
      finish = undefined;
      resetCard();
      resolve();
    };

    // the card has a css transition on all properties, which would fight with gsap
    card.style.transition = 'none';
    const tl = gsap.timeline();
    timeline = tl;

    if (reducedMotion.value === 'reduce') {
      tl.fromTo(card, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.3 });
      tl.call(() => finish?.());
      return;
    }

    // the circle draws itself on the space, then keeps turning until it fades
    tl.fromTo(
      circleEl.value,
      { scale: 0.3, autoAlpha: 0 },
      { scale: 1, autoAlpha: 1, duration: 0.25, ease: 'back.out(1.6)' },
      0
    );
    tl.fromTo(
      circleEl.value,
      { rotation: -120 },
      { rotation: 60, duration: 1, ease: 'power2.out' },
      0
    );
    tl.fromTo(
      pillarEl.value,
      { scaleY: 0, scaleX: 1, autoAlpha: 0 },
      { scaleY: 1, autoAlpha: 1, duration: 0.25, ease: 'power2.out' },
      RISE_START
    );

    // the minion rises out of it as a bright shape, which settles into its card
    tl.fromTo(
      card,
      {
        y: 24,
        scale: 0.5,
        autoAlpha: 0,
        filter: `brightness(4) saturate(0.3) drop-shadow(0 0 14px rgba(${GLOW_COLOR}, 1))`
      },
      {
        y: 0,
        scale: 1,
        duration: RISE_DURATION,
        ease: 'back.out(1.7)'
      },
      RISE_START
    );
    tl.to(card, { autoAlpha: 1, duration: 0.12 }, RISE_START);
    tl.to(
      card,
      {
        filter: `brightness(1) saturate(1) drop-shadow(0 0 0px rgba(${GLOW_COLOR}, 0))`,
        duration: 0.35,
        ease: 'power1.in'
      },
      RISE_START + 0.15
    );
    tl.fromTo(
      flashEl.value,
      { scale: 0.4, autoAlpha: 0.9 },
      {
        scale: 1.5,
        autoAlpha: 0,
        duration: 0.45,
        ease: 'power2.out',
        immediateRender: false
      },
      RISE_START + 0.05
    );

    moteEls.value?.forEach(mote => {
      const x = gsap.utils.random(-65, 65);
      tl.fromTo(
        mote,
        { x, y: gsap.utils.random(10, 55), scale: 1, autoAlpha: 1 },
        {
          x: x + gsap.utils.random(-12, 12),
          y: gsap.utils.random(-130, -60),
          scale: 0,
          autoAlpha: 0,
          duration: gsap.utils.random(0.5, 0.9),
          ease: 'power1.out',
          immediateRender: false
        },
        RISE_START + gsap.utils.random(0, 0.2)
      );
    });

    tl.call(resolve, undefined, RESOLVE_AT);
    // the card is handed back as soon as it is in place: it may be hit before the circle is gone
    tl.call(resetCard, undefined, RISE_START + 0.5);

    tl.to(
      pillarEl.value,
      { scaleX: 0, autoAlpha: 0, duration: 0.3, ease: 'power2.in' },
      RISE_START + RISE_DURATION
    );
    tl.to(
      circleEl.value,
      { scale: 1.3, autoAlpha: 0, duration: 0.4, ease: 'power2.in' },
      0.6
    );
  });
};

onUnmounted(() => {
  timeline?.kill();
  finish?.();
});

defineExpose({ play });
</script>

<template>
  <div class="summon-fx back">
    <svg ref="circle" class="circle" viewBox="-100 -100 200 200">
      <circle r="94" class="thick" />
      <circle r="82" />
      <circle r="88" class="runes" />
      <polygon points="0,-82 71,41 -71,41" />
      <polygon points="0,82 71,-41 -71,-41" />
    </svg>
    <div ref="pillar" class="pillar" />
  </div>
  <div class="summon-fx front">
    <div ref="flash" class="flash" />
    <span v-for="i in MOTE_COUNT" :key="i" ref="motes" class="mote" />
  </div>
</template>

<style scoped lang="postcss">
.summon-fx {
  position: absolute;
  inset: 0;
  pointer-events: none;

  > * {
    position: absolute;
    opacity: 0;
    visibility: hidden;
  }

  &.front {
    z-index: 1;
  }
}

.circle {
  --size: 145px;
  width: var(--size);
  /* wider than its space, which the global svg reset would shrink it to */
  max-width: none;
  height: var(--size);
  left: calc(50% - var(--size) / 2);
  top: calc(50% - var(--size) / 2);
  overflow: visible;
  fill: none;
  stroke: rgb(255 228 120);
  stroke-width: 1.5;
  filter: drop-shadow(0 0 3px rgb(255 190 40))
    drop-shadow(0 0 8px rgb(240 150 20));

  .thick {
    stroke-width: 3;
  }
  .runes {
    stroke-width: 7;
    stroke-dasharray: 3 6 9 5 2 8;
  }
}

.pillar {
  left: 5%;
  right: 5%;
  bottom: 20%;
  height: 190px;
  transform-origin: bottom center;
  background: linear-gradient(
    to right,
    transparent,
    rgb(255 232 150 / 0.85),
    transparent
  );
  mask-image: linear-gradient(to top, black, transparent);
}

.flash {
  inset: 0;
  border-radius: 50%;
  background: radial-gradient(
    circle,
    white 0%,
    rgb(255 225 130 / 0.8) 30%,
    transparent 70%
  );
}

.mote {
  top: 50%;
  left: 50%;
  width: 5px;
  height: 5px;
  margin: -2.5px 0 0 -2.5px;
  background: rgb(255 248 215);
  box-shadow: 0 0 6px 2px rgb(255 190 40);
}
</style>
