<script setup lang="ts">
import type { RouteLocationRaw } from 'vue-router';
import type { CardBlueprint } from '@game/engine/src/card/card-blueprint';
import BlueprintCard from '@/card/components/BlueprintCard.vue';
import CardBack from '@/card/components/CardBack.vue';
import { useStage } from '@/client-v2/composables/useStage';

const { cards } = defineProps<{
  title: string;
  text: string;
  to: RouteLocationRaw;
  /** up to 3, null for the back of a card */
  cards: (CardBlueprint | null)[];
}>();
const { scale } = useStage();
</script>

<template>
  <RouterLink class="news" :to="to">
    <i class="px-frame px-cut" />
    <span
      class="fan"
      :class="`has-${cards.length}`"
      :style="{ '--pixel-scale': 1.35 * scale }"
    >
      <span v-for="(card, index) in cards" :key="index" class="fan-card">
        <BlueprintCard v-if="card" :blueprint="card" :is-tilt-enabled="false" />
        <CardBack v-else />
      </span>
    </span>
    <span class="text">
      <strong>{{ title }}</strong>
      <span>{{ text }}</span>
    </span>
  </RouterLink>
</template>

<style scoped lang="postcss">
.news {
  inset: 0;
}
.text {
  position: absolute;
  inset: auto 1.6rem 1.35rem;
  strong {
    display: block;
    font: 700 2.7rem/1.05 var(--display);
  }
  > span {
    font-size: 1.1rem;
    color: var(--soft);
  }
}
.fan {
  position: absolute;
  left: 50%;
  bottom: 6.5rem;
  width: 0;
  height: 0;
}
/* the cards stick out of the panel, and spread when it is hovered */
.fan-card {
  position: absolute;
  bottom: 0;
  left: 0;
  transform-origin: 50% 130%;
  translate: -50%;
  transition: transform 0.6s var(--spring);
  pointer-events: none;
  &:nth-child(1) {
    transform: translate(-6.6rem, 0.8rem) rotate(-8deg);
  }
  &:nth-child(2) {
    z-index: 1;
    transform: translateY(-1rem);
  }
  &:nth-child(3) {
    transform: translate(6.6rem, 0.8rem) rotate(8deg);
  }
  .news:hover &:nth-child(1) {
    transform: translate(-8.4rem, -0.4rem) rotate(-13deg);
  }
  .news:hover &:nth-child(2) {
    transform: translateY(-3.2rem) scale(1.06);
  }
  .news:hover &:nth-child(3) {
    transform: translate(8.4rem, -0.4rem) rotate(13deg);
  }
}

/* a card on its own, or two: no gap in the middle */
.fan.has-1 .fan-card {
  transform: translateY(-1rem);
}
.fan.has-2 .fan-card:nth-child(2) {
  transform: translate(6.6rem, 0.8rem) rotate(8deg);
}
</style>
