<script setup lang="ts">
import { Icon } from '@iconify/vue';

import { useHiddenParts } from './useHiddenParts';
import { usePanels } from './usePanels';

const emit = defineEmits<{ menu: [] }>();
const { toggleLog } = usePanels();
const LOG = {
  icon: 'mdi:script-text',
  label: 'Battle log',
  onClick: toggleLog
};
const MENU = { icon: 'mdi:cog', label: 'Menu', onClick: () => emit('menu') };
const hidden = useHiddenParts();
const buttons = computed(() =>
  hidden.value.has('log') ? [MENU] : [LOG, MENU]
);
</script>

<template>
  <nav class="side-buttons">
    <button
      v-for="button in buttons"
      :key="button.label"
      class="px-cut plaque"
      :aria-label="button.label"
      @click="button.onClick"
    >
      <Icon :icon="button.icon" />
    </button>
  </nav>
</template>

<style scoped lang="postcss">
.side-buttons {
  --size: 1;
  --p: calc(var(--u) * var(--size));
  display: flex;
  gap: calc(var(--p) * 8);
  button {
    display: grid;
    place-items: center;
    width: calc(var(--p) * 56);
    aspect-ratio: 1;
    font-size: calc(var(--p) * 30);
    color: var(--gold);
    transition: scale 0.3s var(--spring);
    &:hover {
      scale: 1.08;
      filter: brightness(1.2);
    }
  }
}
</style>
