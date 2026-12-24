<script setup lang="ts">
import UiModal from '@/ui/components/UiModal.vue';
import type { CardChangeDay } from '../useCardChangeDays';
import CardChangeItem from './CardChangeItem.vue';
import LazyCard from './LazyCard.vue';

const isOpened = defineModel<boolean>('isOpened', { required: true });
const { days } = defineProps<{ days: CardChangeDay[] }>();

const selectedDayId = ref<number | null>(null);
const selectedDay = computed(
  () => days.find(day => day.id === selectedDayId.value) ?? days[0]
);
</script>

<template>
  <UiModal
    v-model:is-opened="isOpened"
    title="Card changes"
    description="The cards that were recently changed or added to the game"
    :style="{ '--ui-modal-size': 'min(94vw, 118rem)' }"
  >
    <div class="card-changes surface">
      <button
        type="button"
        class="close-button"
        aria-label="Close"
        @click="isOpened = false"
      />

      <nav class="days fancy-scrollbar" aria-label="Days">
        <h2>Card changes</h2>
        <button
          v-for="day in days"
          :key="day.id"
          type="button"
          class="day"
          :class="{ selected: day.id === selectedDay.id }"
          :aria-pressed="day.id === selectedDay.id"
          @click="selectedDayId = day.id"
        >
          {{ day.label }}
          <span class="count" :aria-label="`${day.count} cards`">
            {{ day.count }}
          </span>
        </button>
      </nav>

      <!-- the key scrolls back to the top when another day is selected -->
      <div :key="selectedDay.id" class="content fancy-scrollbar">
        <section v-if="selectedDay.changes.length">
          <h3>Balance changes</h3>
          <ul class="changes">
            <li v-for="change in selectedDay.changes" :key="change.cardId">
              <CardChangeItem
                :before="change.before"
                :after="change.after"
                :summary="change.summary"
              />
            </li>
          </ul>
        </section>

        <section v-if="selectedDay.newCards.length">
          <h3>New cards</h3>
          <ul class="new-cards">
            <li v-for="card in selectedDay.newCards" :key="card.id">
              <LazyCard :blueprint="card" :label="card.name" />
            </li>
          </ul>
        </section>
      </div>
    </div>
  </UiModal>
</template>

<style scoped lang="postcss">
.card-changes {
  --pixel-scale: 2;
  position: relative;
  display: grid;
  grid-template-columns: 14rem 1fr;
  height: 90dvh;
  padding: 0;
  /* the width of the modal */
  @container (width < 72rem) {
    --pixel-scale: 1.5;
  }
}

.close-button {
  position: absolute;
  z-index: 1;
  top: -12px;
  right: -12px;
  width: 39px;
  height: 39px;
  background: url('@/assets/ui/button-close.png') no-repeat center;
  image-rendering: pixelated;
  transition: filter 0.2s var(--ease-2);
  &:hover,
  &:focus-visible {
    filter: brightness(1.3);
  }
}

.days {
  display: flex;
  flex-direction: column;
  gap: var(--size-1);
  /* keeps the divider inside the frame of the modal */
  margin-block: var(--size-6);
  padding: var(--size-1) var(--size-3) var(--size-1) var(--size-5);
  border-right: solid 1px hsl(var(--color-primary-hsl) / 0.3);
  overflow-y: auto;
}

h2 {
  padding-inline: var(--size-2);
  margin-bottom: var(--size-3);
  font-size: var(--font-size-3);
  font-weight: var(--font-weight-7);
}

.day {
  display: flex;
  justify-content: space-between;
  padding: var(--size-2);
  font-weight: var(--font-weight-6);
  text-align: left;
  border: solid 1px transparent;
  transition:
    background-color 0.2s,
    border-color 0.2s;

  &:hover,
  &:focus-visible {
    background: hsl(var(--color-primary-hsl) / 0.1);
  }
  &.selected {
    color: var(--primary);
    background: hsl(var(--color-primary-hsl) / 0.15);
    border-color: hsl(var(--color-primary-hsl) / 0.5);
  }
}

.count {
  font-weight: var(--font-weight-4);
  color: var(--text-3);
}

.content {
  display: flex;
  flex-direction: column;
  gap: var(--size-8);
  margin-block: var(--size-6);
  padding: var(--size-1) var(--size-6);
  overflow-y: auto;
}

h3 {
  margin-bottom: var(--size-4);
  font-size: var(--font-size-3);
  font-weight: var(--font-weight-6);
}

.changes,
.new-cards {
  --card-width: calc(var(--card-v3-width) * var(--pixel-scale));
  display: grid;
  gap: var(--size-7) var(--size-6);
}

.changes {
  /* two cards and the arrow between them */
  grid-template-columns: repeat(
    auto-fill,
    minmax(calc(2 * var(--card-width) + 3.5rem), 1fr)
  );
}

.new-cards {
  grid-template-columns: repeat(auto-fill, var(--card-width));
}
</style>
