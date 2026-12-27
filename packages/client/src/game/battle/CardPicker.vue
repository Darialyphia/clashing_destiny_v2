<script setup lang="ts">
import BattleCard from './BattleCard.vue';
import { usePlaySound } from '@/shared/composables/useSoundEffect';
import MetalButton from './MetalButton.vue';
import { useBattleStage } from './useBattleStage';
import { useCardDetails } from './useCardDetails';
import { CARD, fitCards, useChoiceRoom } from './useChoiceRoom';
import { isPickedAtOnce, useChoices, type PickRequest } from './useChoices';

/** Cards to pick from. When there is only one to pick, a tap is enough. */
const { request } = defineProps<{ request: PickRequest }>();

/** In milliseconds: which one was picked can be seen before the window goes away. */
const FAREWELL = 320;

const { unit } = useBattleStage();
const { answer, isWaiting } = useChoices();
const details = useCardDetails();
const playSound = usePlaySound();

const room = useChoiceRoom(useTemplateRef<HTMLElement>('place'));
const layout = computed(() => fitCards(request.cards.length, room.value));
const isReadable = computed(() => layout.value.scale >= room.value.readable);
// too small to be read: they are shown larger, like the cards of the board
const listeners = new Map(
  request.cards.map(({ id, face }) => [
    id,
    details.listenersOf(() => ({ face }))
  ])
);

const picked = ref<string[]>([]);
const isDone = ref(false);
const isFull = computed(() => picked.value.length >= request.max);
const canConfirm = computed(() => picked.value.length >= request.min);

const confirm = () => {
  if (isDone.value || !canConfirm.value) return;
  isDone.value = true;
  playSound('select');
  answer('pick', picked.value);
};
const toggle = (id: string) => {
  if (isDone.value) return;
  if (isPickedAtOnce(request)) {
    picked.value = [id];
    isDone.value = true;
    playSound('select');
    window.setTimeout(() => answer('pick', [id]), FAREWELL);
    return;
  }
  const isPicked = picked.value.includes(id);
  if (!isPicked && isFull.value && request.max > 1) return;
  playSound(isPicked ? 'cancel-interaction-low' : 'select');
  if (isPicked) picked.value = picked.value.filter(other => other !== id);
  else picked.value = request.max === 1 ? [id] : [...picked.value, id];
};
const confirmLabel = computed(() => {
  const count = picked.value.length;
  if (!count) return request.min ? 'Confirm' : (request.none ?? 'Skip');
  return request.verb ? `${request.verb} ${count}` : 'Confirm';
});
</script>

<template>
  <div ref="place" class="room">
    <ul
      v-if="room.isReady"
      :class="{ 'is-done': isDone, 'is-waiting': isWaiting }"
      :style="{
        // a bit more, or a rounded size could send the last card to the next row
        width: `${layout.width * unit + 2}px`,
        gap: `${room.gap * unit}px`,
        translate: `${room.toMiddle(layout.width) * unit}px 0`
      }"
    >
      <li
        v-for="(card, index) in request.cards"
        :key="card.id"
        :style="{ '--index': index }"
      >
        <button
          class="option"
          :class="{
            'is-picked': picked.includes(card.id),
            'is-lost': picked.includes(card.id) && request.verb,
            'is-out': isFull && request.max > 1 && !picked.includes(card.id)
          }"
          :aria-pressed="picked.includes(card.id)"
          :aria-label="card.face.name"
          :style="{
            width: `${CARD.width * layout.scale * unit}px`,
            height: `${CARD.height * layout.scale * unit}px`
          }"
          v-on="isReadable ? {} : listeners.get(card.id)!"
          @click="toggle(card.id)"
          @contextmenu.prevent
          @dragstart.prevent
        >
          <BattleCard
            class="face"
            :face="card.face"
            :style="{ '--pixel-scale': layout.scale * unit }"
          />
          <b v-if="request.verb" class="verb outlined">{{ request.verb }}</b>
        </button>
      </li>
    </ul>
  </div>
  <MetalButton
    v-if="!isPickedAtOnce(request) && !isWaiting"
    class="confirm"
    :label="confirmLabel"
    :disabled="!canConfirm"
    @click="confirm"
  />
</template>

<style scoped lang="postcss">
.room {
  display: grid;
  place-content: center;
}
ul {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
}
li {
  animation: deal 0.28s var(--ease-out-3) calc(var(--index) * 45ms) backwards;
}
.option {
  position: relative;
  display: block;
  padding: 0;
  border-radius: calc(var(--u) * 6);
  user-select: none;
  -webkit-touch-callout: none;
  touch-action: manipulation;
  transition:
    transform 0.2s var(--ease-out-3),
    opacity 0.2s ease,
    filter 0.2s ease;
  filter: drop-shadow(0 calc(var(--u) * 4) calc(var(--u) * 8) #0d0a11);
  @media (hover: hover) {
    &:hover {
      transform: translateY(calc(var(--u) * -6));
      filter: drop-shadow(0 0 calc(var(--u) * 3) #a9efff)
        drop-shadow(0 0 calc(var(--u) * 9) #35d6ff);
    }
  }
  &.is-picked {
    filter: drop-shadow(0 0 calc(var(--u) * 2) #ffe08a)
      drop-shadow(0 0 calc(var(--u) * 9) #ffc65c);
  }
  &.is-out {
    filter: brightness(0.5) saturate(0.5);
  }
}
.face {
  pointer-events: none;
  transition: filter 0.2s ease;
}
/* it won't be in the hand anymore */
.is-lost {
  &.option {
    filter: drop-shadow(0 0 calc(var(--u) * 2) #ff8f9b)
      drop-shadow(0 0 calc(var(--u) * 8) #e0485e);
  }
  .face {
    filter: brightness(0.42) saturate(0.55);
  }
}
.verb {
  position: absolute;
  inset: 38% calc(var(--u) * -3) auto;
  padding: 0.35em 0;
  text-align: center;
  font: 800 calc(var(--u) * 34) / 1 var(--display);
  color: white;
  background: linear-gradient(#d4596a, #9c2b40);
  box-shadow:
    0 calc(var(--u) * -2) #ffb3bd,
    0 calc(var(--u) * 2) #ffb3bd;
  opacity: 0;
  scale: 1.25;
  transition:
    opacity 0.12s ease,
    scale 0.2s var(--ease-out-3);
  .is-lost & {
    opacity: 1;
    scale: 1;
  }
  .is-phone & {
    font-size: calc(var(--u) * 20);
    --stroke: 3;
  }
}
.is-done .option:not(.is-picked) {
  opacity: 0.25;
}
.is-done .is-picked:not(.is-lost) {
  transform: scale(1.06);
}
/* only the opponent's choice is left */
.is-waiting .option.option:not(.is-picked) {
  opacity: 0.7;
}
@keyframes deal {
  from {
    opacity: 0;
    transform: translateY(18%) scale(0.92);
  }
}
@media (prefers-reduced-motion: reduce) {
  li {
    animation: none;
  }
  .option {
    transition: none;
  }
}
</style>
