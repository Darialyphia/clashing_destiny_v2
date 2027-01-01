<script setup lang="ts">
import type { BoardSkinId } from '@game/engine/src/board/board-skins';
import { assets } from '@/assets';
import { getBoardLook } from './looks';
import { paintGround } from './paint-ground';

/** The whole picture of a board, outside of a game: the one a player has on their own side. */
const { skinId } = defineProps<{
  /** null for the default board */
  skinId: BoardSkinId | null;
}>();

const look = computed(() => getBoardLook(skinId, 'mine'));
const canvas = useTemplateRef('canvas');
watchEffect(
  () => {
    if (canvas.value && look.value.ground) {
      paintGround(canvas.value, look.value.ground, 3);
    }
  },
  { flush: 'post' }
);
</script>

<template>
  <img
    v-if="look.image"
    class="board-preview"
    :src="assets[`boards/${look.image}.webp`].path"
    alt=""
    draggable="false"
  />
  <canvas
    v-else
    ref="canvas"
    class="board-preview"
    width="540"
    height="180"
    aria-hidden="true"
  />
</template>

<style scoped lang="postcss">
.board-preview {
  display: block;
  width: 100%;
  aspect-ratio: 3;
  object-fit: cover;
}
canvas.board-preview {
  image-rendering: pixelated;
}
</style>
