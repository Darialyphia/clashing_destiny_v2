<script setup lang="ts">
import { assets } from '@/assets';
import type { UnopenedBoosterPack } from './packOpener.types';

const { packs, hiddenPackIds, isDisabled } = defineProps<{
  packs: UnopenedBoosterPack[];
  /** packs that are in the 3D scene right now: held, flying back, or opening */
  hiddenPackIds: string[];
  isDisabled: boolean;
}>();

const emit = defineEmits<{
  pickUp: [pack: UnopenedBoosterPack, event: PointerEvent];
}>();

const root = useTemplateRef('root');

/** The middle of the stack on screen, where packs fly back to. */
const anchor = () => {
  const rect = root.value?.getBoundingClientRect();
  if (!rect) return { x: 0, y: window.innerHeight };
  return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
};
defineExpose({ anchor });

const visibleCount = computed(
  () => packs.filter(pack => !hiddenPackIds.includes(pack.id)).length
);
</script>

<template>
  <div
    ref="root"
    class="pack-stack"
    :class="{ 'is-disabled': isDisabled }"
    :data-count="visibleCount"
  >
    <button
      v-for="(pack, index) of packs"
      :key="pack.id"
      class="stack-pack"
      :class="{ 'is-hidden': hiddenPackIds.includes(pack.id) }"
      :style="{
        '--bg': assets[`ui/packs/${pack.icon}`]?.css,
        '--index': index,
        zIndex: packs.length - index
      }"
      :disabled="isDisabled"
      :aria-label="`Pick up pack ${index + 1}`"
      @pointerdown.prevent="emit('pickUp', pack, $event)"
    />
  </div>
</template>

<style scoped lang="postcss">
.pack-stack {
  position: relative;
  width: calc(95px * 2 + 60px);
  height: calc(98px * 2);

  &::after {
    content: attr(data-count);
    position: absolute;
    bottom: -15px;
    left: 95px;
    z-index: 100;
    background: var(--red-10);
    color: white;
    border-radius: 50%;
    width: 30px;
    height: 30px;
    display: grid;
    place-items: center;
    font-size: var(--font-size-3);
    border: solid 3px black;
  }
}

.stack-pack {
  position: absolute;
  bottom: 0;
  left: calc(6px * min(var(--index), 10));
  width: calc(95px * 2);
  height: calc(98px * 2);
  background: var(--bg) center / cover;
  image-rendering: pixelated;
  cursor: grab;
  touch-action: none;
  filter: drop-shadow(0 10px 12px hsl(0 0% 0% / 0.6));
  transition:
    transform 0.3s var(--ease-bounce-2),
    filter 0.3s,
    opacity 0.2s;

  &:hover:not(:disabled) {
    filter: drop-shadow(0 0 14px hsl(45 100% 60% / 0.8));
    transform: translateY(-14px) rotate(-3deg);
  }

  &.is-hidden {
    opacity: 0;
    pointer-events: none;
    transition: none;
  }

  .is-disabled & {
    cursor: not-allowed;
    filter: grayscale(0.7) brightness(0.7);
  }
}
</style>
