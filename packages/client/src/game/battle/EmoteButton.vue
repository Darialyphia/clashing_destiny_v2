<script setup lang="ts">
import { Icon } from '@iconify/vue';
import { onClickOutside, useEventListener } from '@vueuse/core';
import type { EmoteId } from '@game/api';
import EmoteGrid from '@/emotes/EmoteGrid.vue';
import { usePlaySound } from '@/shared/composables/useSoundEffect';
import { useEmotes } from '../composables/useEmotes';

/** Opens the emotes of the player, to say something to their opponent. */
const emotes = useEmotes();
const playSound = usePlaySound();
const isOpen = ref(false);

const toggle = () => {
  isOpen.value = !isOpen.value;
  playSound('select');
};
const pick = (id: EmoteId) => {
  emotes?.send?.(id);
  isOpen.value = false;
};
const toggleMute = () => {
  if (!emotes) return;
  emotes.isMuted.value = !emotes.isMuted.value;
  playSound('select');
};

onClickOutside(useTemplateRef<HTMLElement>('root'), () => {
  isOpen.value = false;
});
useEventListener(
  window,
  'keydown',
  event => {
    if (event.key !== 'Escape' || !isOpen.value) return;
    // it isn't meant for the menu
    event.stopPropagation();
    isOpen.value = false;
  },
  { capture: true }
);
</script>

<template>
  <div v-if="emotes?.send" ref="root" class="emote-button">
    <button
      class="px-cut plaque toggle"
      aria-label="Emotes"
      title="Emotes"
      :aria-expanded="isOpen"
      @click="toggle"
    >
      <Icon icon="mdi:chat-processing" />
    </button>
    <Transition name="picker">
      <div v-if="isOpen" class="picker">
        <div class="px-cut plaque">
          <EmoteGrid :disabled="emotes.isWaiting.value" @pick="pick" />
          <p v-if="emotes.isWaiting.value" role="status">Wait a few seconds</p>
          <button
            v-else-if="emotes.areOthersShown.value"
            class="mute"
            @click="toggleMute"
          >
            <Icon
              :icon="
                emotes.isMuted.value ? 'mdi:message-off' : 'mdi:message-text'
              "
            />
            {{ emotes.isMuted.value ? 'Unmute opponent' : 'Mute opponent' }}
          </button>
        </div>
      </div>
    </Transition>
  </div>
</template>

<style scoped lang="postcss">
.toggle {
  display: grid;
  place-items: center;
  width: calc(var(--u) * 52);
  aspect-ratio: 1;
  font-size: calc(var(--u) * 28);
  color: var(--gold);
  transition: scale 0.3s var(--spring);
  &:hover {
    scale: 1.08;
    filter: brightness(1.2);
  }
  .is-phone & {
    width: calc(var(--u) * 36);
    font-size: calc(var(--u) * 20);
  }
}
/* over the hand and what is said */
.picker {
  position: absolute;
  z-index: 10;
  left: 0;
  bottom: calc(100% + var(--u) * 8);
  transform-origin: 10% 100%;
  filter: drop-shadow(0 calc(var(--u) * 4) calc(var(--u) * 8) #0d0a11cc);
  .plaque {
    --emote: calc(var(--u) * 64);
    display: grid;
    justify-items: center;
    gap: calc(var(--u) * 8);
    padding: calc(var(--u) * 16) calc(var(--u) * 16) calc(var(--u) * 12);
    white-space: nowrap;
  }
  .is-phone & .plaque {
    --emote: calc(var(--u) * 46);
    gap: calc(var(--u) * 4);
    padding: calc(var(--u) * 9) calc(var(--u) * 9) calc(var(--u) * 6);
  }
  p,
  .mute {
    display: flex;
    align-items: center;
    gap: 0.4em;
    margin: 0;
    /* tall enough for a finger */
    min-height: calc(var(--u) * 32);
    padding-inline: 0.8em;
    font-weight: 700;
    color: var(--soft);
  }
  .mute:hover {
    color: white;
  }
}
.picker-enter-active,
.picker-leave-active {
  transition:
    opacity 0.12s,
    scale 0.25s var(--spring);
}
.picker-enter-from,
.picker-leave-to {
  opacity: 0;
  scale: 0.8;
}
</style>
