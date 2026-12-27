<script setup lang="ts">
import { sprites } from '@/assets';
import Card from '@/card/components/cardV3/index.vue';
import { provideRichTextContext } from '../composables/useRichText';
import type { CardFace } from './battle';
import { useHiddenParts } from './useHiddenParts';

/** A whole card, to be read. It's as large as `--pixel-scale` says, and never enlarged with a transform, that would blur it. */
const { face } = defineProps<{ face: CardFace }>();
provideRichTextContext({ card: ref(null) });
const hidden = useHiddenParts();
const shown = computed(() =>
  hidden.value.has('costs')
    ? { ...face, manaCost: null, manaSupply: null }
    : face
);
</script>

<template>
  <Card
    :card="{ ...shown, id: face.name }"
    :sprite="sprites[face.art.sprite] ?? null"
    :is-foil="face.isFoil"
    :card-skin-id="face.skinId"
    :is-tilt-enabled="false"
  />
</template>
