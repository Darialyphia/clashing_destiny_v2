<script setup lang="ts">
import { CARDS_DICTIONARY } from '@game/engine/src/card/sets';
import {
  HoverCardRoot,
  HoverCardContent,
  HoverCardTrigger,
  HoverCardPortal
} from 'reka-ui';
import BlueprintCard from '@/card/components/BlueprintCard.vue';
import type { ShallowRef } from 'vue';
import { useLongPressHoverCard } from '@/shared/composables/useLongPressHoverCard';
const el = useTemplateRef('el') as Readonly<ShallowRef<HTMLSpanElement | null>>;
const isOpen = useLongPressHoverCard(el);

const card = computed(() => {
  const text = el.value?.textContent || '';
  return Object.values(CARDS_DICTIONARY).find(card => {
    const withStrippedPLural = text.replace(/s$/, '');
    return card.name === text || card.name === withStrippedPLural;
  });
});
</script>

<template>
  <HoverCardRoot v-model:open="isOpen" :open-delay="250" :close-delay="0">
    <HoverCardTrigger>
      <span class="card" tabindex="0" ref="el"><slot /></span>
    </HoverCardTrigger>
    <HoverCardPortal>
      <HoverCardContent class="z-10" side="top" prioritize-position>
        <div>
          <BlueprintCard v-if="card" :blueprint="card" />
        </div>
      </HoverCardContent>
    </HoverCardPortal>
  </HoverCardRoot>
</template>

<style scoped lang="postcss">
.card {
  @media (pointer: coarse) {
    user-select: none;
    -webkit-touch-callout: none;
  }
  color: var(--green-4);
}
</style>
