<script setup lang="ts">
import CardText from '@/card/components/CardText.vue';
import CardArranger from './CardArranger.vue';
import CardPicker from './CardPicker.vue';
import MetalButton from './MetalButton.vue';
import QuestionPanel from './QuestionPanel.vue';
import { useBattleStage } from './useBattleStage';
import { useChoices } from './useChoices';
import { useTurns } from './useTurns';

/**
 * What the player has to choose before the game goes on, over the board.
 * It can't be closed, only put aside for a look at the board: the button for that stays where it is.
 */
const { unit, isPhone } = useBattleStage();
const {
  current: request,
  count,
  isAside,
  isWaiting,
  toggleAside
} = useChoices();
const { clock, isHurried } = useTurns();
const title = computed(() =>
  isWaiting.value ? 'Waiting for your opponent…' : (request.value?.label ?? '')
);
const toggleLabel = computed(() => {
  if (isAside.value) return isPhone.value ? 'Back' : 'Back to the choice';
  return isPhone.value ? 'See board' : 'See the board';
});
</script>

<template>
  <Transition name="window">
    <section
      v-if="request"
      class="choice"
      :class="{ 'is-aside': isAside }"
      role="dialog"
      :aria-label="title"
    >
      <i class="veil" />
      <!-- the symbols of the text are as large as this says -->
      <h2 :style="{ '--pixel-scale': (isPhone ? 2.3 : 4.8) * unit }">
        <CardText :text="title" />
      </h2>
      <div
        v-if="clock && !isWaiting"
        class="time"
        :class="{ 'is-hurried': isHurried }"
        role="timer"
        :aria-label="`${clock.remaining} seconds left`"
      >
        <i :style="{ scale: `${clock.remaining / clock.max} 1` }" />
        <b v-if="isHurried" class="outlined">{{ clock.remaining }}</b>
      </div>
      <CardPicker
        v-if="request.kind === 'pick'"
        :key="count"
        :request="request"
      />
      <CardArranger
        v-else-if="request.kind === 'arrange'"
        :key="count"
        :request="request"
      />
      <QuestionPanel v-else :key="count" :request="request" />
    </section>
  </Transition>
  <Transition name="toggle">
    <MetalButton
      v-if="request"
      class="toggle"
      :label="toggleLabel"
      :is-quiet="!isAside"
      @click="toggleAside"
    />
  </Transition>
</template>

<style scoped lang="postcss">
.choice {
  position: absolute;
  z-index: 30;
  inset: 0;
  transition:
    opacity 0.16s ease,
    visibility 0.16s;
  &.is-aside {
    opacity: 0;
    visibility: hidden;
  }
}
.veil {
  position: absolute;
  inset: 0;
  background: radial-gradient(ellipse 80% 80%, #0d0a11d9, #0d0a11f0);
}
h2 {
  position: absolute;
  top: calc(var(--u) * 138);
  inset-inline: 0;
  margin: 0;
  text-align: center;
  font: 700 calc(var(--u) * 42) / 1.2 var(--display);
  color: #fff1d4;
  --card-text-color: #fff1d4;
  :deep(.card-text) {
    line-height: inherit;
  }
  .is-phone & {
    top: calc(var(--u) * 9);
    font-size: calc(var(--u) * 20);
  }
}
/* the time that is left, under the title */
.time {
  position: absolute;
  top: calc(var(--u) * 196);
  left: 50%;
  translate: -50% 0;
  width: calc(var(--u) * 420);
  height: calc(var(--u) * 7);
  background: #3b2f45;
  i {
    position: absolute;
    inset: 0;
    background: #ffd76e;
    transition: scale 1s linear;
  }
  b {
    position: absolute;
    left: calc(100% + 0.5em);
    top: 50%;
    translate: 0 -50%;
    font:
      900 calc(var(--u) * 34) / 1 'Lato',
      sans-serif;
    color: #ff8d7f;
  }
  &.is-hurried i {
    background: #ff4f3d;
  }
  .is-phone & {
    top: calc(var(--u) * 36);
    width: calc(var(--u) * 220);
    height: calc(var(--u) * 3);
    b {
      font-size: calc(var(--u) * 17);
    }
  }
}
/* where the cards go, and the button that ends the choice */
.choice :deep(.room) {
  position: absolute;
  inset: calc(var(--u) * 226) calc(var(--u) * 120) calc(var(--u) * 240);
  .is-phone & {
    top: calc(var(--u) * 44);
    bottom: calc(var(--u) * 10);
    left: calc(var(--safe-left) + var(--u) * 10);
    right: calc(var(--safe-right) + var(--u) * 98);
  }
}
.choice :deep(.confirm) {
  position: absolute;
  bottom: calc(var(--u) * 130);
  left: 50%;
  translate: -50% 0;
  .is-phone & {
    --w: 82;
    --h: 66;
    --text: 19;
    --inset: 0;
    width: calc(var(--u) * 82);
    left: auto;
    right: calc(var(--safe-right) + var(--u) * 7);
    bottom: auto;
    top: calc(50% + var(--u) * 42);
    translate: none;
  }
}
/* on a phone, it takes the place of the button that ends the turn */
.toggle {
  position: absolute;
  z-index: 31;
  right: calc(var(--safe-right) + var(--u) * 24);
  bottom: calc(var(--u) * 24);
  --w: 250;
  --h: 70;
  --text: 28;
  .is-phone & {
    --w: 82;
    --h: 51;
    --text: 17;
    --inset: 0;
    width: calc(var(--u) * 82);
    right: calc(var(--safe-right) + var(--u) * 7);
    bottom: auto;
    top: 50%;
    translate: 0 -50%;
  }
}

.window-enter-active,
.window-leave-active,
.toggle-enter-active,
.toggle-leave-active {
  transition: opacity 0.18s ease;
}
.window-enter-from,
.window-leave-to,
.toggle-enter-from,
.toggle-leave-to {
  opacity: 0;
}
</style>
