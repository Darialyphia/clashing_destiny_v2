<script setup lang="ts">
import ClockBadge from './ClockBadge.vue';
import { useBattleFx } from './useBattleFx';
import { useTargeting } from './useTargeting';
import { useTurns } from './useTurns';

/**
 * Ends the player's action: the control used the most, right where the thumb is. Its edge is the time that is left.
 * While targets are picked, it says that there are enough of them, or it's the way out, if there is one.
 */
const { isMyMove, hasOpponentPassed } = defineProps<{
  isMyMove: boolean;
  /** the turn ends if the player passes now */
  hasOpponentPassed: boolean;
}>();
const { current: request, decline, confirm } = useTargeting();
const { pass, whyNot, watched, clock, isHurried, isLastTurn, isBetweenTurns } =
  useTurns();

const isUsable = computed(() =>
  request.value
    ? !!request.value.decline || !!request.value.canConfirm
    : isMyMove && !whyNot()
);
const label = computed(() => {
  if (request.value?.canConfirm) return 'Confirm';
  if (request.value) return request.value.decline ?? 'Pass';
  if (isBetweenTurns.value) return 'Next turn';
  if (watched?.value) return watched.value.name;
  if (!isMyMove) return 'Enemy turn';
  return hasOpponentPassed ? 'End turn' : 'Pass';
});
const detail = computed(() => {
  if (request.value) return null;
  if (isLastTurn.value) return 'Final turn';
  if (watched?.value) return isBetweenTurns.value ? null : watched.value.detail;
  return isMyMove && hasOpponentPassed ? 'They passed' : null;
});
/** passing isn't the same any more: there's no more playing after it */
const endsTurn = computed(
  () => isUsable.value && !request.value && hasOpponentPassed
);
const fx = useBattleFx();
const button = useTemplateRef('button');
// it's the player's move again
watch(
  () => isMyMove,
  isMine => {
    if (!isMine) return;
    fx.animate(
      button.value,
      [
        { transform: 'none', filter: 'brightness(1)' },
        { transform: 'scale(1.14)', filter: 'brightness(1.6)', offset: 0.3 },
        { transform: 'none', filter: 'brightness(1)' }
      ],
      { duration: 420, easing: 'ease-out' }
    );
  }
);
const press = () => {
  if (request.value?.canConfirm) confirm();
  else if (request.value) decline();
  else pass();
};
</script>

<template>
  <button
    id="pass-button"
    ref="button"
    class="turn"
    :class="{
      'is-waiting': !isUsable,
      'is-way-out': request?.decline && !request.canConfirm,
      'is-end': endsTurn,
      'is-long': label.length > 5,
      'is-watched': watched,
      'is-timed': clock,
      'is-hurried': isHurried
    }"
    :style="
      clock && { '--time-left': `${(clock.remaining / clock.max) * 360}deg` }
    "
    :disabled="!isUsable"
    @click="press"
  >
    <i class="rim px-cut" />
    <span class="face px-cut play-face">
      <strong>{{ label }}</strong>
      <small v-if="detail" :class="{ 'is-final': isLastTurn }">
        {{ detail }}
      </small>
    </span>
    <ClockBadge class="seconds" />
  </button>
</template>

<style scoped lang="postcss">
.turn {
  --size: 1;
  --p: calc(var(--u) * var(--size));
  --step: calc(var(--p) * 5);
  position: relative;
  width: calc(var(--p) * var(--w, 210));
  height: calc(var(--p) * var(--h, 84));
  filter: drop-shadow(0 calc(var(--p) * 5) calc(var(--p) * 6) #0d0a11b3);
  transition: scale 0.35s var(--spring);
  &:not(:disabled):hover {
    scale: 1.05;
  }
  &:not(:disabled):active {
    scale: 0.94;
  }
}
.rim {
  position: absolute;
  inset: 0;
  background: linear-gradient(#fff1c9, var(--gold) 30%, var(--bronze));
}
/* it empties like the hand of a clock would sweep it */
.is-timed {
  .rim {
    --on: #ffd76e;
    background: conic-gradient(
      var(--on) var(--time-left),
      #3b2f45 calc(var(--time-left) + 1deg)
    );
    transition: --time-left 1s linear;
  }
  .face {
    inset: calc(var(--p) * 9);
  }
  &.is-hurried .rim {
    --on: #ff4f3d;
  }
}
.face {
  position: absolute;
  inset: calc(var(--p) * 5);
  display: grid;
  place-content: center;
  justify-items: center;
}
small {
  margin-top: 0.15em;
  font: 700 calc(var(--p) * var(--text, 44) * 0.4) / 1 var(--display);
  color: #fff1d4;
  &.is-final {
    color: #ffe27a;
  }
}
/* the time is almost up */
.seconds {
  position: absolute;
  right: 0;
  top: 0;
  translate: 32% -42%;
  font-size: calc(var(--p) * var(--text, 44) * 0.8);
  /* the screen ends right after the button */
  .is-phone & {
    right: auto;
    left: 0;
    translate: -32% -42%;
  }
}
/* a name can be long */
.is-watched strong {
  overflow: hidden;
  max-width: calc(var(--p) * (var(--w, 210) - 26));
  text-overflow: ellipsis;
  white-space: nowrap;
}
strong {
  font: 800 calc(var(--p) * var(--text, 44)) / 1 var(--display);
  color: white;
}
.is-way-out .face {
  background: linear-gradient(#e2707b, #b83a4d 50%, #96283c 52%, #b83a4d);
}
.is-end {
  .face {
    background: linear-gradient(#ffdf7e, #f0a92e 50%, #d98a17 52%, #f0a92e);
  }
  .face {
    text-shadow: none;
  }
  strong {
    color: #3a1d06;
    text-shadow: 0 calc(var(--p) * 1.5) #ffeaa8;
  }
  small {
    color: #5a2f08;
    text-shadow: none;
  }
  /* once, for the player to see that the button is another one */
  animation: end-of-turn 0.5s var(--spring);
}
@keyframes end-of-turn {
  from {
    scale: 1.22;
  }
}
@media (prefers-reduced-motion: reduce) {
  .is-end {
    animation: none;
  }
}
.is-long strong {
  font-size: calc(var(--p) * var(--text, 44) * 0.82);
}
.is-waiting {
  .face {
    background: linear-gradient(#544c5c, #3a3441 52%, #2d2833 54%, #3a3441);
  }
  strong {
    font-size: calc(var(--p) * var(--text, 44) * 0.6);
    color: var(--soft);
  }
}
</style>
