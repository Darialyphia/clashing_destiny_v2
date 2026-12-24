<script setup lang="ts">
import { useSnapCarousel } from '@/shared/composables/useSnapCarousel';
import FancyButton from '@/ui/components/FancyButton.vue';
import { useCardChangeDays } from '../useCardChangeDays';
import CardChangeItem from './CardChangeItem.vue';
import CardChangesModal from './CardChangesModal.vue';
import LazyCard from './LazyCard.vue';

const days = useCardChangeDays();

// only the latest day is showcased, the others are in the modal
const latestDay = computed(() => days.value.at(0));
const slides = computed(() => {
  if (!latestDay.value) return [];
  const { changes, newCards } = latestDay.value;
  return [
    ...changes.map(change => ({
      id: change.cardId,
      change,
      newCard: null
    })),
    ...newCards.map(newCard => ({ id: newCard.id, change: null, newCard }))
  ];
});

const track = useTemplateRef('track');
const { activeIndex, isDragging, isFree, scrollToSlide, dragListeners } =
  useSnapCarousel(track);

const isModalOpened = ref(false);
</script>

<template>
  <section
    v-if="latestDay"
    class="balance-changes surface"
    aria-labelledby="balance-changes-title"
  >
    <header>
      <div>
        <h2 id="balance-changes-title">Card changes</h2>
        <p class="day">{{ latestDay.label }}</p>
      </div>

      <div v-if="slides.length > 1" class="controls">
        <button
          type="button"
          aria-label="Previous card"
          :disabled="activeIndex === 0"
          @click="scrollToSlide(activeIndex - 1)"
        >
          <span class="i-mdi-chevron-left" aria-hidden="true" />
        </button>
        <span class="position" aria-live="polite">
          {{ activeIndex + 1 }} / {{ slides.length }}
        </span>
        <button
          type="button"
          aria-label="Next card"
          :disabled="activeIndex === slides.length - 1"
          @click="scrollToSlide(activeIndex + 1)"
        >
          <span class="i-mdi-chevron-right" aria-hidden="true" />
        </button>
      </div>
    </header>

    <!-- the key goes back to the first slide when a new day starts -->
    <ul
      ref="track"
      :key="latestDay.id"
      class="track"
      :class="{ free: isFree, dragging: isDragging }"
      v-on="dragListeners"
    >
      <li
        v-for="(slide, index) in slides"
        :key="slide.id"
        class="slide"
        :class="{ active: index === activeIndex, single: slide.newCard }"
      >
        <div class="slide-content fancy-scrollbar">
          <CardChangeItem
            v-if="slide.change"
            :before="slide.change.before"
            :after="slide.change.after"
            :summary="slide.change.summary"
          />
          <template v-else>
            <LazyCard :blueprint="slide.newCard" :label="slide.newCard.name" />
            <p class="new">New card</p>
          </template>
        </div>
      </li>
    </ul>

    <div v-if="slides.length > 1" class="ticks" aria-hidden="true">
      <span
        v-for="(slide, index) in slides"
        :key="slide.id"
        :class="{ active: index === activeIndex }"
      />
    </div>

    <FancyButton
      text="See all changes"
      size="sm"
      class="see-all"
      @click="isModalOpened = true"
    />

    <CardChangesModal v-model:is-opened="isModalOpened" :days="days" />
  </section>
</template>

<style scoped lang="postcss">
.balance-changes {
  --pixel-scale: 1.5;
  display: flex;
  flex-direction: column;
  gap: var(--size-3);
  width: 34rem;
  /* it would cover the booster packs */
  @media (width < 83rem) {
    width: 30rem;
  }
  /* leaves room for a line of text below the cards */
  @media (height < 50rem) {
    gap: var(--size-1);
    padding-block: var(--size-4);
  }
}

header,
.ticks,
.see-all {
  flex-shrink: 0;
}

header {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

h2 {
  font-size: var(--font-size-3);
  font-weight: var(--font-weight-7);
}

.day {
  font-size: var(--font-size-1);
  color: var(--text-3);
}

.controls {
  display: flex;
  align-items: center;
  gap: var(--size-2);

  button {
    display: grid;
    place-content: center;
    width: 36px;
    aspect-ratio: 1;
    font-size: var(--font-size-4);
    color: var(--primary);
    background: hsl(var(--color-primary-hsl) / 0.1);
    border: solid 1px hsl(var(--color-primary-hsl) / 0.5);
    transition: background-color 0.2s;
    &:hover:not(:disabled) {
      background: hsl(var(--color-primary-hsl) / 0.3);
    }
    &:disabled {
      opacity: 0.35;
    }
  }
}

.position {
  min-width: 3.5rem;
  text-align: center;
  font-variant-numeric: tabular-nums;
}

.track {
  --edge: var(--size-3);
  position: relative;
  display: flex;
  gap: var(--size-2);
  min-height: 0;
  /* up to the frame of the panel */
  margin-inline: calc(-1 * var(--size-5));
  overflow: auto hidden;
  overscroll-behavior-x: contain;
  scroll-snap-type: x mandatory;
  scrollbar-width: none;
  mask-image: linear-gradient(
    to right,
    transparent,
    black var(--edge),
    black calc(100% - var(--edge)),
    transparent
  );
  cursor: grab;
  user-select: none;
  &.free {
    scroll-snap-type: none;
  }
  &.dragging {
    cursor: grabbing;
  }
}

.slide {
  --arrow-space: 2.5rem;
  --slide-width: calc(
    2 * var(--card-v3-width) * var(--pixel-scale) + var(--arrow-space) + 2 *
      var(--size-1)
  );
  flex-shrink: 0;
  display: flex;
  width: var(--slide-width);
  /* a card and three lines of text, more if a slide of the day needs it */
  min-height: calc(var(--card-v3-height) * var(--pixel-scale) + 5.5rem);
  scroll-snap-align: center;
  /* too short for the whole panel: long texts scroll */
  @media (height < 50rem) {
    min-height: 0;
  }

  &.single {
    --slide-width: calc(
      var(--card-v3-width) * var(--pixel-scale) + 2 * var(--size-1)
    );
  }
  /* the first and last ones can be centered too */
  &:first-child {
    margin-inline-start: calc(50% - var(--slide-width) / 2);
  }
  &:last-child {
    margin-inline-end: calc(50% - var(--slide-width) / 2);
  }
}

/* scaled instead of the slide itself, whose size is what the scroll snaps to */
.slide-content {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--size-2);
  /* what sticks out of the cards must not be cut off */
  padding: var(--size-1) var(--size-1) 0;
  overflow: hidden auto;
  /* the other slides shrink towards the active one, so that they still peek in */
  transform-origin: right center;
  transition:
    opacity 0.25s,
    scale 0.25s;
  .slide.active ~ .slide > & {
    transform-origin: left center;
  }
  .slide:not(.active) > & {
    opacity: 0.45;
    scale: 0.92;
  }
}

/* cards only let touch screens scroll vertically, which would block swipes */
.track :deep(.card-perspective-wrapper) {
  touch-action: manipulation;
}

.ticks {
  display: flex;
  justify-content: center;
  gap: 3px;
  > span {
    flex: 1;
    max-width: 20px;
    height: 4px;
    background: hsl(var(--color-primary-hsl) / 0.25);
    transition: background-color 0.25s;
    &.active {
      background: var(--primary);
    }
  }
}

.new {
  font-weight: var(--font-weight-6);
  color: var(--primary);
}

.see-all {
  align-self: center;
}
</style>
