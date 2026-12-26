<script setup lang="ts">
import BlueprintCard from '@/card/components/BlueprintCard.vue';
import PodiumPlace from './PodiumPlace.vue';
import type { PlayedCard } from './prototypePlayers';
import { usePrototype } from './usePrototype';

/** The three cards a player plays the most. */
const { cards } = defineProps<{
  /** the most played one first */
  cards: PlayedCard[];
}>();

const { scale, isCompact } = usePrototype();
const previewed = ref<number | null>(null);
</script>

<template>
  <section class="podium" aria-labelledby="podium-title">
    <ol>
      <PodiumPlace
        v-for="(played, index) in cards"
        :key="played.card.id"
        :rank="index + 1"
        :played="played"
        @pointerenter="previewed = index"
        @pointerleave="previewed = null"
        @focusin="previewed = index"
        @focusout="previewed = null"
      />
    </ol>
    <div class="base">
      <h2 id="podium-title">Most played cards</h2>
    </div>

    <Transition name="preview">
      <div
        v-if="previewed !== null"
        :key="previewed"
        class="preview"
        :style="{ '--pixel-scale': (isCompact ? 2 : 2.4) * scale }"
      >
        <BlueprintCard
          :blueprint="cards[previewed].card"
          :is-tilt-enabled="false"
        />
      </div>
    </Transition>
  </section>
</template>

<style scoped lang="postcss">
.podium {
  position: relative;
}
ol {
  display: grid;
  grid-template-columns: 1fr 1.12fr 1fr;
  align-items: end;
  padding: 0 1.6rem;
  list-style: none;
}
/* the wider block everything stands on */
.base {
  position: relative;
  z-index: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 1rem;
  height: 3.1rem;
  padding-top: 0.4rem;
  background: linear-gradient(var(--raised), var(--surface));
  box-shadow:
    0 0 0 0.25rem var(--ink),
    0 1.2rem 1.6rem 0.4rem rgb(from var(--ink) r g b / 0.55),
    inset 0 0.2rem 0 var(--gold),
    inset 0 0.45rem 0 var(--bronze);
  &::before,
  &::after {
    content: '';
    width: 0.5rem;
    aspect-ratio: 1;
    rotate: 45deg;
    background: var(--bronze);
  }
}
h2 {
  font: 700 1.35rem/1 var(--display);
  color: var(--gold);
}

.preview {
  position: absolute;
  z-index: 2;
  bottom: 0;
  left: calc(100% + 1rem);
  pointer-events: none;
  filter: drop-shadow(0 1.5rem 2rem rgb(from var(--ink) r g b / 0.8));
}
.preview-enter-active {
  transition:
    opacity 0.12s,
    scale 0.4s var(--spring);
}
.preview-leave-active {
  display: none;
}
.preview-enter-from {
  opacity: 0;
  scale: 0.85;
}
</style>
