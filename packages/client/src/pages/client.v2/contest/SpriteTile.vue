<script setup lang="ts">
import { useIntersectionObserver } from '@vueuse/core';
import CardStrip from '@/client-v2/components/CardStrip.vue';
import {
  designBlueprint,
  EMPTY_DESIGN,
  spriteName
} from '@/contest/card-design';

/** A sprite to pick. Its image is only loaded once it is scrolled to: there are hundreds, of thousands of pixels each. */
const { spriteId } = defineProps<{ spriteId: string }>();

const root = useTemplateRef('root');
const isSeen = ref(false);
const { stop } = useIntersectionObserver(root, ([{ isIntersecting }]) => {
  if (!isIntersecting) return;
  isSeen.value = true;
  stop();
});
const card = computed(() =>
  designBlueprint(spriteId, { ...EMPTY_DESIGN, spriteId })
);
</script>

<template>
  <button
    ref="root"
    type="button"
    class="sprite-tile"
    :title="spriteName(spriteId)"
    :aria-label="spriteName(spriteId)"
  >
    <CardStrip v-if="isSeen" :card="card" :size="1.5" class="art" />
  </button>
</template>

<style scoped lang="postcss">
.sprite-tile {
  aspect-ratio: 1;
  background: radial-gradient(var(--raised), var(--surface));
  .art {
    width: 100%;
    height: 100%;
    transition: scale 0.4s var(--spring);
  }
  &:hover .art {
    scale: 1.1;
  }
  &[aria-pressed='true'] {
    background: radial-gradient(#2f7f92, #16414f);
    box-shadow: inset 0 0 0 0.19rem var(--cyan);
  }
  .client-v2 &:focus-visible {
    outline-offset: -0.19rem;
  }
}
</style>
