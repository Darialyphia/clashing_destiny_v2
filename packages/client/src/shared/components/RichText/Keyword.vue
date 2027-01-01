<script setup lang="ts">
import { KEYWORDS } from '@game/engine/src/card/card-keywords';
import { isString } from '@game/shared';
import {
  HoverCardRoot,
  HoverCardContent,
  HoverCardTrigger,
  HoverCardPortal
} from 'reka-ui';
import type { ShallowRef } from 'vue';
import { useLongPressHoverCard } from '@/shared/composables/useLongPressHoverCard';

const el = useTemplateRef('el') as Readonly<ShallowRef<HTMLSpanElement | null>>;
const isOpen = useLongPressHoverCard(el);

const keyword = computed(() => {
  const text = el.value?.textContent?.toLowerCase() || '';
  return Object.values(KEYWORDS).find(keyword => {
    return (
      text.match(new RegExp(`^${keyword.name.toLowerCase()}$`)) ||
      keyword.aliases.some(alias => {
        return isString(alias)
          ? text.match(alias.toLowerCase())
          : text.match(alias);
      })
    );
  });
});

const textContent = computed(() => el.value?.textContent || '');

const value = computed(() => {
  if (!keyword.value) return '';

  const namePattern = keyword.value.name.replace('X', '(.+)');
  const match = textContent.value.match(new RegExp(`^${namePattern}$`, 'i'));

  // mentioned without an amount (Spellpower...): the generic description
  return match?.[1] || 'X';
});

const nameWithValues = computed(() => {
  if (!keyword.value) return '';

  return keyword.value.name.replace(' X', ` ${value.value}`);
});

const descriptionWithValues = computed(() => {
  if (!keyword.value) return '';

  return keyword.value.description
    .replaceAll(' X ', ` ${value.value} `)
    .replace(/\+X/, `+${value.value}`)
    .replace(/\-X/, `-${value.value}`);
});
</script>

<template>
  <HoverCardRoot v-model:open="isOpen" :open-delay="250" :close-delay="0">
    <HoverCardTrigger>
      <span ref="el" class="keyword"><slot /></span>
    </HoverCardTrigger>
    <HoverCardPortal>
      <HoverCardContent class="z-10" side="top">
        <article>
          <div class="keyword-card" v-if="keyword">
            <div class="font-600">{{ nameWithValues }}</div>
            <p class="text-0">{{ descriptionWithValues }}</p>
          </div>
        </article>
      </HoverCardContent>
    </HoverCardPortal>
  </HoverCardRoot>
</template>

<style scoped lang="postcss">
.keyword {
  @media (pointer: coarse) {
    user-select: none;
    -webkit-touch-callout: none;
  }
  font-weight: var(--font-weight-7);
  color: hsl(from currentColor h s calc(l - 20));
  color: #f8eabb;
}

.keyword-card {
  max-width: 30ch;
  padding: var(--size-3);
  background-color: black;
  color: #f8eabb;
  padding: var(--size-2) var(--size-3);
  font-family: var(--font-system-ui);
  font-size: 14px;
  border: solid 1px #bb8225;
  box-shadow: 0 2px 10px rgba(0, 0, 0, 0.5);
}
</style>
