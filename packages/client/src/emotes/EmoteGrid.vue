<script setup lang="ts">
import type { EmoteId } from '@game/api';
import EmoteImage from './EmoteImage.vue';
import { useMyEmotes } from './useMyEmotes';

/** The emotes the player can choose from, each as large as `--emote`. */
defineProps<{ disabled?: boolean }>();
const emit = defineEmits<{ pick: [id: EmoteId] }>();
const emotes = useMyEmotes();
</script>

<template>
  <ul class="emote-grid">
    <li v-for="id in emotes" :key="id">
      <button
        type="button"
        :title="id"
        :disabled="disabled"
        @click="emit('pick', id)"
      >
        <EmoteImage :id="id" class="emote" />
      </button>
    </li>
  </ul>
</template>

<style scoped lang="postcss">
.emote-grid {
  display: grid;
  grid-template-columns: repeat(4, auto);
  justify-content: center;
  gap: calc(var(--emote) * 0.12);
  margin: 0;
  padding: 0;
  list-style: none;
}
button {
  display: block;
  padding: calc(var(--emote) * 0.04);
  transition: scale 0.3s var(--spring);
  &:not(:disabled):hover {
    scale: 1.14;
  }
  &:not(:disabled):active {
    scale: 0.94;
  }
  &:disabled {
    filter: saturate(0.2) brightness(0.65);
  }
}
.emote {
  width: var(--emote);
  height: var(--emote);
}
</style>
