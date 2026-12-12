<script setup lang="ts">
import type { RouteLocationRaw } from 'vue-router';
import { useMe } from '@/auth/composables/useMe';
import PlayerBadge from '@/player/components/PlayerBadge.vue';
import PlayerCurrencies from '@/player/components/PlayerCurrencies.vue';
import SettingsMenu from '@/player/components/SettingsMenu.vue';
import SelectableSounds from '@/shared/components/SelectableSounds.vue';
import { useSoundEffect } from '@/shared/composables/useSoundEffect';
import type { OverworldNpcId } from '../overworldMap';
import { useOverworld } from '../useOverworld';
import { useOverworldKeyboard } from '../useOverworldKeyboard';
import { useOverworldNpcs } from '../useOverworldNpcs';
import OverworldDialogue from './OverworldDialogue.vue';
import OverworldLabels from './OverworldLabels.vue';

const emit = defineEmits<{ leave: [] }>();

const { data: me } = useMe();
const router = useRouter();
const npcs = useOverworldNpcs();
const { isPaused, heldDirections, hasWalked, npcInRangeId, talkingNpcId } =
  useOverworld();

const dialogue = useTemplateRef('dialogue');

const talkSound = useSoundEffect('select');
const travelSound = useSoundEffect('whoosh');

const talkingNpc = computed(
  () => npcs.value.find(npc => npc.id === talkingNpcId.value) ?? null
);
const talkTo = (id: OverworldNpcId) => {
  if (id === talkingNpcId.value) return;
  talkingNpcId.value = id;
  talkSound.value?.play();
};

const stopTalking = () => {
  talkingNpcId.value = null;
};
// the context outlives this page: coming back must not resume the conversation
onUnmounted(stopTalking);

const travel = (to: RouteLocationRaw) => {
  travelSound.value?.play();
  router.push(to);
};

useOverworldKeyboard({
  heldDirections,
  isPaused,
  onDirection(direction) {
    if (!dialogue.value) return;
    if (direction === 'up') dialogue.value.moveSelection(-1);
    if (direction === 'down') dialogue.value.moveSelection(1);
  },
  onAction() {
    if (dialogue.value) dialogue.value.confirm();
    else if (npcInRangeId.value) talkTo(npcInRangeId.value);
  },
  onCancel: stopTalking
});
</script>

<template>
  <div class="overworld">
    <OverworldLabels :npcs="npcs" @talk="talkTo" />

    <PlayerBadge
      v-if="me"
      :name="me.username"
      :slug="me.slug"
      class="flex gap-3 absolute top-4 left-8"
    >
      <div class="mmr dual-text" :data-text="`MMR ${Math.round(me.mmr)}`">
        MMR {{ Math.round(me.mmr) }}
      </div>
    </PlayerBadge>

    <PlayerCurrencies class="absolute top-6 right-8" />

    <nav class="side-menu" aria-label="Menu">
      <SelectableSounds>
        <RouterLink
          :to="{ name: 'Collection' }"
          class="collection"
          aria-label="Collection"
          title="Collection"
        />
      </SelectableSounds>
      <SettingsMenu />
    </nav>

    <button class="leave-button" @click="emit('leave')">Classic menu</button>

    <div class="bottom">
      <OverworldDialogue
        v-if="talkingNpc"
        ref="dialogue"
        :key="talkingNpc.id"
        :npc="talkingNpc"
        @travel="travel"
        @close="stopTalking"
      />
      <Transition>
        <p v-if="!hasWalked && !talkingNpc" class="hint">
          <kbd>WASD</kbd>
          or
          <kbd>←</kbd>
          <kbd>↑</kbd>
          <kbd>↓</kbd>
          <kbd>→</kbd>
          Walk
          <kbd class="ml-4">Space</kbd>
          Talk
        </p>
      </Transition>
    </div>
  </div>
</template>

<style scoped lang="postcss">
.overworld {
  position: relative;
  height: 100dvh;
  overflow: hidden;
}

kbd {
  padding: var(--size-05) var(--size-2);
  font-family: inherit;
  font-size: var(--font-size-0);
  color: var(--text-1);
  background: rgb(32 26 41);
  border: solid 1px rgb(175 125 72);
  border-radius: var(--radius-2);
}

.mmr {
  font-size: var(--font-size-2);
  font-weight: var(--font-weight-6);
}

.side-menu {
  position: absolute;
  top: var(--size-11);
  right: var(--size-8);
  display: flex;
  flex-direction: column;
  gap: var(--size-3);
  padding: var(--size-4) var(--size-3);
  background: #000000aa;
  border-radius: var(--radius-pill);
  /* stays reachable during a conversation, even on a screen where the dialogue is as high as the menu */
  z-index: 1;
  > *:hover {
    filter: brightness(1.3);
  }

  @screen lt-lg {
    flex-direction: row;
    top: var(--size-10);
    padding: var(--size-2) var(--size-4);
  }
}

.collection {
  display: block;
  width: 32px;
  height: 32px;
  background-image: url('@/assets/icons/collection.png');
  background-size: cover;
}

.leave-button {
  position: absolute;
  bottom: var(--size-8);
  right: var(--size-8);
  padding: var(--size-2) var(--size-4);
  background: #000000aa;
  border-radius: var(--radius-pill);
  &:hover {
    color: var(--primary);
  }
}

.bottom {
  position: absolute;
  inset-inline: 0;
  bottom: var(--size-8);
  display: grid;
  place-items: center;
  pointer-events: none;

  @screen lt-lg {
    bottom: var(--size-2);
  }

  > * {
    grid-area: 1 / 1;
    pointer-events: auto;
  }
}

.hint {
  display: flex;
  align-items: center;
  gap: var(--size-2);
  padding: var(--size-2) var(--size-4);
  background: #000000aa;
  border-radius: var(--radius-pill);

  &:is(.v-enter-active, .v-leave-active) {
    transition: opacity 0.4s var(--ease-2);
  }
  &:is(.v-enter-from, .v-leave-to) {
    opacity: 0;
  }
}
</style>
