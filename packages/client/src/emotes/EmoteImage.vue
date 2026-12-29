<script setup lang="ts">
import { assets } from '@/assets';

/** Its name instead when it has no art: an emote can be withdrawn after it was sent. */
const { id } = defineProps<{ id: string }>();
const art = computed(() => assets[`emotes/${id}`]);
</script>

<template>
  <img v-if="art" :src="art.path" :alt="id" draggable="false" />
  <span v-else>{{ id }}</span>
</template>

<style scoped lang="postcss">
img {
  display: block;
  max-width: none;
  image-rendering: pixelated;
}
</style>
