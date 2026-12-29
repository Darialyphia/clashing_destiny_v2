<script setup lang="ts">
import { useTemplateRef } from 'vue';
import CardText from '../CardText.vue';
import { useResizeObserver } from '@vueuse/core';

const { description, abilities } = defineProps<{
  description: string;
  abilities?: string[];
}>();

const getPixelScale = () => {
  let el: HTMLElement | null = descriptionBox.value;
  if (!el) return 1;
  let scale = getComputedStyle(el).getPropertyValue('--pixel-scale');
  while (!scale) {
    if (!el!.parentElement) return 1;
    el = el!.parentElement;
    scale = getComputedStyle(el).getPropertyValue('--pixel-scale');
  }

  return parseFloat(scale) || 1;
};

const setVariableFontSize = (
  box: HTMLElement,
  sizeRef: Ref<number>,
  min: number,
  max: number
) => {
  const inner = box.firstChild as HTMLElement;
  const outerHeight = box.clientHeight;

  if (inner.clientHeight <= outerHeight) {
    return;
  }
  let size = max;
  const step = 0.5;
  const scale = getPixelScale(); // text size uses half pixel scale in calculation

  while (inner.clientHeight > outerHeight && size > min) {
    size -= step;
    box.style.fontSize = `${size * scale}px`;
  }
  box.style.fontSize = '';
  sizeRef.value = size;
};
const descriptionBox = useTemplateRef('description-box');

const DESCRIPTION_MIN_TEXT_SIZE = 5;
const DESCRIPTION_MAX_TEXT_SIZE = 7;
const descriptionFontSize = ref(DESCRIPTION_MAX_TEXT_SIZE);

const resizeDescription = () => {
  if (!descriptionBox.value) return;
  setVariableFontSize(
    descriptionBox.value,
    descriptionFontSize,
    DESCRIPTION_MIN_TEXT_SIZE,
    DESCRIPTION_MAX_TEXT_SIZE
  );
};

useResizeObserver(descriptionBox, resizeDescription);
// the box keeps its size when the text changes, and a shorter text can be larger again
watch(
  () => [description, ...(abilities ?? [])].join('\n'),
  async () => {
    descriptionFontSize.value = DESCRIPTION_MAX_TEXT_SIZE;
    await nextTick();
    resizeDescription();
  }
);
</script>

<template>
  <div ref="description-box" class="description parallax">
    <div>
      <CardText :text="description" />
      <CardText v-for="ability in abilities" :key="ability" :text="ability" />
    </div>
  </div>
</template>

<style scoped lang="postcss">
.description {
  --card-text-color: #d1b07d;
  height: calc(65px * var(--pixel-scale));
  position: absolute;
  top: calc(108px * var(--pixel-scale));
  left: calc(10px * var(--pixel-scale));
  width: calc(100% - (20px * var(--pixel-scale)));
  font-size: calc(1px * var(--pixel-scale) * v-bind(descriptionFontSize));
  overflow: hidden;
  line-height: 1.2;
  -webkit-text-stroke: calc(2px * var(--pixel-scale)) black;
  paint-order: stroke fill;
  padding-inline: calc(2px * var(--pixel-scale));
  text-align: left;
  > * {
    display: inline-block;
  }
}
</style>
