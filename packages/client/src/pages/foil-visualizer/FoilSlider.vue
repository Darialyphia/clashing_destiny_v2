<script setup lang="ts">
import { SliderRange, SliderRoot, SliderThumb, SliderTrack } from 'reka-ui';

const value = defineModel<number>({ required: true });

const { label, min, max, step } = defineProps<{
  label: string;
  min: number;
  max: number;
  step: number;
}>();

// the slider can have several thumbs, this one has a single value
const values = computed({
  get: () => [value.value],
  set: ([first]) => {
    value.value = first;
  }
});
</script>

<template>
  <label class="foil-slider">
    <span>{{ label }}</span>
    <span class="value">{{ value }}</span>
    <SliderRoot
      v-model="values"
      :min="min"
      :max="max"
      :step="step"
      class="slider"
    >
      <SliderTrack class="slider-track">
        <SliderRange class="slider-range" />
      </SliderTrack>
      <SliderThumb class="slider-thumb" :aria-label="label" />
    </SliderRoot>
  </label>
</template>

<style scoped lang="postcss">
.foil-slider {
  display: grid;
  grid-template-columns: 1fr auto;
  gap: var(--size-1);
  padding: var(--size-2) var(--size-5) var(--size-2) var(--size-2);
  font-size: var(--font-size-2);
  user-select: none;
}

.value {
  color: var(--text-2);
}

.slider {
  grid-column: 1 / -1;
  position: relative;
  display: flex;
  align-items: center;
  touch-action: none;
  height: 20px;
}

.slider-track {
  background-color: var(--gray-7);
  position: relative;
  flex-grow: 1;
  border-radius: var(--radius-pill);
  height: 3px;
}

.slider-range {
  position: absolute;
  background-color: white;
  border-radius: var(--radius-pill);
  height: 100%;
}

.slider-thumb {
  display: block;
  width: var(--size-4);
  height: var(--size-4);
  background-color: white;
  border-radius: var(--radius-3);
  &:hover {
    background-color: var(--primary);
  }
}
</style>
