<script setup lang="ts">
import EmoteImage from '@/emotes/EmoteImage.vue';
import { useEmotes } from '../composables/useEmotes';
import type { BattlePlayer } from './battle';

/** What a player says, next to their portrait. */
const { player } = defineProps<{
  player: Pick<BattlePlayer, 'id' | 'side' | 'name'>;
}>();
const emotes = useEmotes();
const emote = computed(() => emotes?.emoteOf(player.id));
</script>

<template>
  <Transition name="say">
    <div
      v-if="emote"
      :key="emote.key"
      class="bubble"
      :class="player.side"
      role="status"
      :aria-label="`${player.name}: ${emote.id}`"
    >
      <i class="tail" />
      <div class="px-cut plaque"><EmoteImage :id="emote.id" class="emote" /></div>
    </div>
  </Transition>
</template>

<style scoped lang="postcss">
/* the edge of the screen is above one portrait and under the other */
.bubble {
  --size: 128;
  --tail: calc(var(--u) * 20);
  position: absolute;
  z-index: 9;
  /* beside the button that opens the emotes, which stays in sight */
  left: calc(var(--u) * 60);
  pointer-events: none;
  filter: drop-shadow(0 calc(var(--u) * 4) calc(var(--u) * 6) #0d0a11cc);
  &.mine {
    bottom: calc(100% + var(--tail) * 0.6);
    transform-origin: 15% 100%;
  }
  &.theirs {
    top: calc(100% + var(--tail) * 0.6);
    transform-origin: 15% 0;
  }
  .is-phone & {
    --size: 64;
    --tail: calc(var(--u) * 12);
    left: calc(var(--u) * 32);
  }
}
.plaque {
  padding: calc(var(--u) * 10);
  .is-phone & {
    padding: calc(var(--u) * 6);
  }
  .emote {
    width: calc(var(--u) * var(--size));
    height: calc(var(--u) * var(--size));
  }
}
.tail {
  position: absolute;
  left: calc(var(--tail) * 0.6);
  width: var(--tail);
  height: var(--tail);
  background: var(--trim, var(--gold));
  .mine & {
    top: calc(100% - 1px);
    clip-path: polygon(0 0, 100% 0, 0 100%);
  }
  .theirs & {
    bottom: calc(100% - 1px);
    clip-path: polygon(0 100%, 100% 100%, 0 0);
  }
}
.say-enter-active {
  transition:
    opacity 0.1s,
    scale 0.35s var(--spring);
}
.say-leave-active {
  transition:
    opacity 0.2s,
    scale 0.2s;
}
.say-enter-from {
  opacity: 0;
  scale: 0.3;
}
.say-leave-to {
  opacity: 0;
  scale: 0.8;
}
</style>
