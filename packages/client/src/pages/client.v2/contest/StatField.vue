<script setup lang="ts">
import { CARD_DESIGN_STAT_MAX } from '@game/api';
import { clamp } from '@game/shared';

const { label, icon } = defineProps<{ label: string; icon: string }>();
const value = defineModel<number>({ required: true });

const set = (next: number) => {
  value.value = clamp(Math.trunc(next) || 0, 0, CARD_DESIGN_STAT_MAX);
};
const onInput = (event: Event) => {
  const { value: typed } = event.target as HTMLInputElement;
  if (typed) set(Number(typed));
};
// what was typed may not be what was kept: emptied, or out of bounds
const showKept = (event: Event) => {
  (event.target as HTMLInputElement).value = String(value.value);
};
</script>

<template>
  <div class="stat-field" role="group" :aria-label="label">
    <span class="label">
      <img :src="icon" alt="" />
      {{ label }}
    </span>
    <div class="value">
      <button
        type="button"
        :aria-label="`Less ${label}`"
        :disabled="value <= 0"
        @click="set(value - 1)"
      >
        <span class="i-mdi-minus" />
      </button>
      <input
        type="number"
        inputmode="numeric"
        min="0"
        :max="CARD_DESIGN_STAT_MAX"
        :aria-label="label"
        :value="value"
        @input="onInput"
        @change="showKept"
      />
      <button
        type="button"
        :aria-label="`More ${label}`"
        :disabled="value >= CARD_DESIGN_STAT_MAX"
        @click="set(value + 1)"
      >
        <span class="i-mdi-plus" />
      </button>
    </div>
  </div>
</template>

<style scoped lang="postcss">
.stat-field {
  flex: 1;
  min-width: 8rem;
}
.label {
  display: flex;
  align-items: center;
  gap: 0.4rem;
  margin-bottom: 0.4rem;
  font-size: 1.1rem;
  font-weight: 700;
  white-space: nowrap;
  color: var(--gold);
  img {
    height: 1.5rem;
    image-rendering: pixelated;
  }
}
.value {
  display: flex;
  height: 2.9rem;
  background: var(--sunk);
  box-shadow: inset 0 0 0 0.12rem var(--line);
  button {
    flex: none;
    display: grid;
    place-items: center;
    width: 2.6rem;
    font-size: 1.4rem;
    color: var(--gold);
    &:not(:disabled):hover {
      color: white;
      background: var(--raised);
    }
    &:disabled {
      opacity: 0.3;
    }
  }
}
input {
  flex: 1;
  width: 0;
  min-width: 0;
  padding: 0;
  border: 0;
  font: 800 1.7rem/1 var(--display);
  text-align: center;
  color: var(--bone);
  background: none;
  appearance: textfield;
  &::-webkit-inner-spin-button {
    display: none;
  }
}
</style>
