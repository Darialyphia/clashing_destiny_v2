<script setup lang="ts">
import { useStageBoxes } from './useDrag';
import { SPARKS, useBattleFx } from './useBattleFx';
import { useBattleStage, type StagePoint } from './useBattleStage';
import { SCORING, useTurns, type Scoring } from './useTurns';
import { scoreId, type BattleField } from './battle';

/** The victory point of a battlefield, on its way to the player who won it. */
const { fields, points } = defineProps<{
  fields: BattleField[];
  /** what each player has before this one */
  points: Record<Scoring['side'], number>;
}>();
const { unit, isPhone } = useBattleStage();
const { boxOf } = useStageBoxes();
const { scoring } = useTurns();
const fx = useBattleFx();
const star = useTemplateRef('star');

/** In milliseconds: it comes out of the winner's influence, then flies to its place. */
const POP = 190;
const FLIGHT = SCORING - POP;
/** how high it goes over the straight line, for the distance it covers */
const ARC = 0.42;
const STEPS = 16;

const fly = async ({ fieldId, side }: Scoring) => {
  await nextTick();
  const field = fields.find(({ id }) => id === fieldId);
  const from = field && fx.find(`[data-drop="${scoreId(field)}"] .${side}`);
  const track = fx.find(`[data-points="${side}"]`);
  const to =
    track?.querySelector(`[data-point="${points[side] + 1}"]`) ?? track;
  if (!from || !to || !star.value) return;
  const start = boxOf(from).center;
  const end = boxOf(to).center;
  const top: StagePoint = {
    x: (start.x + end.x) / 2,
    y:
      Math.min(start.y, end.y) -
      Math.hypot(end.x - start.x, end.y - start.y) * ARC
  };
  /** on a curve that goes over the board */
  const along = (part: number): StagePoint => {
    const rest = 1 - part;
    const on = (axis: 'x' | 'y') =>
      rest * rest * start[axis] +
      2 * rest * part * top[axis] +
      part * part * end[axis];
    return { x: on('x'), y: on('y') };
  };
  const at = ({ x, y }: StagePoint, scale: number, turn = 0) =>
    `translate(${x}px, ${y}px) translate(-50%, -50%) rotate(${turn}deg) scale(${scale})`;
  const size = Math.min(
    1,
    to.getBoundingClientRect().width / star.value.offsetWidth
  );

  fx.burst(start, { colors: SPARKS.gold, count: 22, power: 0.6 });
  fx.animate(
    star.value,
    [
      { transform: at(start, 0, -90), opacity: 1, easing: 'ease-out' },
      { transform: at(start, 1.2), opacity: 1, offset: (POP * 0.7) / SCORING },
      ...Array.from({ length: STEPS + 1 }, (_, step) => {
        const time = step / STEPS;
        // it leaves slowly and arrives at full speed
        const part = time ** 1.7;
        return {
          transform: at(along(part), 1 + (size - 1) * part, 360 * part),
          opacity: 1,
          offset: (POP + FLIGHT * time) / SCORING
        };
      })
    ],
    { duration: SCORING, fill: 'both' }
  );
  // sparks stay behind it
  for (const time of [0.35, 0.5, 0.65, 0.8, 0.92]) {
    window.setTimeout(
      () =>
        fx.burst(along(time ** 1.7), {
          colors: SPARKS.gold,
          count: 5,
          power: 0.2
        }),
      POP + FLIGHT * time
    );
  }
  window.setTimeout(() => {
    fx.burst(end, { colors: SPARKS.gold, count: 32, power: 0.7 });
    fx.shake(4);
  }, SCORING);
};
watch(scoring, now => now && fly(now));
</script>

<template>
  <i
    v-if="scoring"
    ref="star"
    class="star"
    :style="{ width: `${(isPhone ? 54 : 110) * unit}px` }"
  />
</template>

<style scoped lang="postcss">
.star {
  position: absolute;
  z-index: 34;
  left: 0;
  top: 0;
  aspect-ratio: 27 / 26;
  background: url('@/assets/ui/score.png') center / 100% 100%;
  image-rendering: pixelated;
  opacity: 0;
  pointer-events: none;
  filter: drop-shadow(0 0 calc(var(--u) * 5) #ffe9a8)
    drop-shadow(0 0 calc(var(--u) * 18) #ffb52e);
}
</style>
