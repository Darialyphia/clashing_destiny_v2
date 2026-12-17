<script setup lang="ts">
import { useSoundEffect } from '@/shared/composables/useSoundEffect';
import gsap from 'gsap';

const ALLY_COLOR = '240, 220, 86';
const ENEMY_COLOR = '255, 107, 107';

const color = ref(ALLY_COLOR);
const labelText = ref('');

const starEl = useTemplateRef('star');
const burstEl = useTemplateRef('burst');
const labelEl = useTemplateRef('label');

const whooshSound = useSoundEffect('whoosh');
const landSound = useSoundEffect('score');

const getCenter = (el: HTMLElement) => {
  const rect = el.getBoundingClientRect();
  return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
};

/**
 * End of turn, a battlefield was won: the winner's influence swells and sends a Victory Point star
 * to the winner's track, the loser's influence fades.
 * Resolves once the star has landed and onLand has been called.
 */
const playWin = ({
  winnerCounter,
  loserCounter,
  location,
  target,
  isAlly,
  onLand
}: {
  winnerCounter: HTMLElement;
  loserCounter: HTMLElement;
  location: HTMLElement;
  target: HTMLElement;
  isAlly: boolean;
  onLand: () => void;
}) => {
  return new Promise<void>(resolve => {
    const star = starEl.value;
    const burst = burstEl.value;
    if (!star || !burst) return resolve();

    color.value = isAlly ? ALLY_COLOR : ENEMY_COLOR;
    const glow = (blur: number) =>
      `brightness(1.5) drop-shadow(0 0 ${blur}px rgba(${color.value}, 1))`;
    const from = getCenter(winnerCounter);
    const to = getCenter(target);
    // hops over the board on its way to the track
    const control = {
      x: (from.x + to.x) / 2,
      y: Math.min(from.y, to.y) - 60
    };

    location.style.transition = 'none';
    const tl = gsap.timeline({
      onComplete() {
        location.style.transition = '';
        gsap.set([winnerCounter, loserCounter, location, target], {
          clearProps: 'transform,filter'
        });
        gsap.set([star, burst], { clearProps: 'all' });
      }
    });

    // the battlefield is decided: the winner swells, the loser fades
    tl.to(
      winnerCounter,
      { scale: 1.6, filter: glow(14), duration: 0.3, ease: 'back.out(3)' },
      0
    );
    tl.to(
      loserCounter,
      { scale: 0.8, filter: 'brightness(0.4)', duration: 0.3 },
      0
    );
    tl.to(location, { filter: glow(18), duration: 0.3 }, 0);

    // the star is born on the winner's influence and flies to its slot on the track
    gsap.set(star, { x: from.x, y: from.y });
    tl.fromTo(
      star,
      { scale: 0, rotation: -90, autoAlpha: 1 },
      { scale: 2, rotation: 0, duration: 0.3, ease: 'back.out(2.5)' },
      0.2
    );
    tl.call(
      () => {
        whooshSound.value?.play();
      },
      undefined,
      0.55
    );
    tl.to(
      star,
      {
        motionPath: { path: [control, to], curviness: 1.2 },
        scale: 1,
        rotation: 360,
        duration: 0.55,
        ease: 'power2.inOut'
      },
      0.55
    );

    // lands: the slot lights up
    tl.addLabel('land', 1.1);
    tl.call(
      () => {
        landSound.value?.play();
        onLand();
      },
      undefined,
      'land'
    );
    tl.set(star, { autoAlpha: 0 }, 'land');
    tl.set(burst, { x: to.x, y: to.y }, 'land');
    tl.fromTo(
      burst,
      { scale: 0.5, autoAlpha: 1 },
      { scale: 2.5, autoAlpha: 0, duration: 0.5, ease: 'power2.out' },
      'land'
    );
    tl.fromTo(
      target,
      { scale: 2, filter: glow(12) },
      {
        scale: 1,
        filter: 'brightness(1)',
        duration: 0.6,
        ease: 'elastic.out(1.2, 0.4)'
      },
      'land'
    );
    tl.to(
      [winnerCounter, loserCounter, location],
      { scale: 1, filter: 'brightness(1)', duration: 0.3 },
      'land'
    );
    tl.call(resolve, undefined, 'land+=0.25');
  });
};

/**
 * End of turn, a contested battlefield ended tied: nobody gets its Victory Point.
 */
const playTie = ({
  counters,
  location
}: {
  counters: HTMLElement[];
  location: HTMLElement;
}) => {
  return new Promise<void>(resolve => {
    const labelNode = labelEl.value;
    if (!labelNode) return resolve();
    labelText.value = 'Tie';
    const tl = gsap.timeline({
      onComplete() {
        gsap.set(counters, { clearProps: 'transform' });
        gsap.set(labelNode, { clearProps: 'all' });
        resolve();
      }
    });
    const { x, y } = getCenter(location);
    gsap.set(labelNode, { x, y });
    tl.to(
      counters,
      { keyframes: { x: [0, -5, 4, -3, 2, 0] }, duration: 0.45, ease: 'none' },
      0
    );
    tl.fromTo(
      labelNode,
      { scale: 0.5, autoAlpha: 0 },
      { scale: 1, autoAlpha: 1, duration: 0.25, ease: 'back.out(2)' },
      0
    );
    tl.to(labelNode, { y: y - 30, autoAlpha: 0, duration: 0.4 }, 0.8);
  });
};

defineExpose({ playWin, playTie });
</script>

<template>
  <Teleport to="body">
    <div class="victory-fx" :style="{ '--fx-color': `rgb(${color})` }">
      <div ref="star" class="star" />
      <div ref="burst" class="burst" />
      <div ref="label" class="label">{{ labelText }}</div>
    </div>
  </Teleport>
</template>

<style scoped lang="postcss">
.victory-fx {
  position: fixed;
  inset: 0;
  pointer-events: none;
  z-index: 10;
}

.star,
.burst,
.label {
  position: absolute;
  top: 0;
  left: 0;
  opacity: 0;
  visibility: hidden;
}

.star {
  width: 27px;
  height: 26px;
  margin: -13px 0 0 -13.5px;
  background: url('@/assets/ui/score.png');
  filter: drop-shadow(0 0 6px var(--fx-color));
}

.burst {
  width: 30px;
  aspect-ratio: 1;
  margin: -15px 0 0 -15px;
  border-radius: 50%;
  border: solid 2px white;
  box-shadow:
    0 0 12px var(--fx-color),
    inset 0 0 8px var(--fx-color);
}

.label {
  translate: -50% -50%;
  font-size: 28px;
  font-weight: var(--font-weight-9);
  text-transform: uppercase;
  color: white;
  -webkit-text-stroke: 5px black;
  paint-order: stroke fill;
}
</style>
