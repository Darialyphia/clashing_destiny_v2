<script lang="ts">
import { PLAYER_SPAWN } from '../overworldMap';
import type { Direction } from '../overworldMovement';

// kept between visits, so that the player comes back from a page where they left
const player = {
  ...PLAYER_SPAWN,
  facing: 'down' as Direction,
  isWalking: false
};
const hasWalked = ref(false);
</script>

<script setup lang="ts">
import { useElementSize, useRafFn } from '@vueuse/core';
import type { RouteLocationRaw } from 'vue-router';
import { useMe } from '@/auth/composables/useMe';
import PlayerBadge from '@/player/components/PlayerBadge.vue';
import PlayerCurrencies from '@/player/components/PlayerCurrencies.vue';
import SettingsMenu from '@/player/components/SettingsMenu.vue';
import SelectableSounds from '@/shared/components/SelectableSounds.vue';
import { useSoundEffect } from '@/shared/composables/useSoundEffect';
import type { OverworldNpcId } from '../overworldMap';
import { findNpcInRange, walk } from '../overworldMovement';
import { createOverworldRenderer, getWorldScale } from '../overworldRenderer';
import { useOverworldKeyboard } from '../useOverworldKeyboard';
import { useOverworldNpcs } from '../useOverworldNpcs';
import OverworldDialogue from './OverworldDialogue.vue';

const emit = defineEmits<{ leave: [] }>();

// a longer frame, e.g. after switching tabs, must not send the player through a wall
const MAX_FRAME_MS = 50;

const { data: me } = useMe();
const router = useRouter();
const npcs = useOverworldNpcs();

const root = useTemplateRef('root');
const canvas = useTemplateRef('canvas');
const labels = useTemplateRef('labels');
const dialogue = useTemplateRef('dialogue');

const { width, height } = useElementSize(root);
const scale = computed(() => getWorldScale(width.value, height.value));
const canvasSize = computed(() => ({
  width: Math.ceil(width.value / scale.value),
  height: Math.ceil(height.value / scale.value)
}));

const talkSound = useSoundEffect('select');
const travelSound = useSoundEffect('whoosh');

const npcInRangeId = ref<OverworldNpcId | null>(null);
const talkingNpcId = ref<OverworldNpcId | null>(null);
const talkingNpc = computed(
  () => npcs.value.find(npc => npc.id === talkingNpcId.value) ?? null
);
const talkTo = (id: OverworldNpcId) => {
  talkingNpcId.value = id;
  talkSound.value?.play();
};

const stopTalking = () => {
  talkingNpcId.value = null;
};

const travel = (to: RouteLocationRaw) => {
  travelSound.value?.play();
  router.push(to);
};

const { heldDirections, isKeyboardTaken } = useOverworldKeyboard({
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

const movePlayer = (delta: number) => {
  const canWalk = !talkingNpcId.value && !isKeyboardTaken();
  const next = canWalk ? walk(player, heldDirections, delta / 1000) : player;

  player.isWalking = next.x !== player.x || next.y !== player.y;
  if (canWalk && heldDirections.size > 0) {
    player.facing = [...heldDirections].at(-1)!;
  }
  player.x = next.x;
  player.y = next.y;

  if (player.isWalking) hasWalked.value = true;
  npcInRangeId.value = findNpcInRange(player)?.id ?? null;
};

const isReady = ref(false);
let renderer: Awaited<ReturnType<typeof createOverworldRenderer>> | null = null;

const loop = useRafFn(
  ({ delta, timestamp }) => {
    const frameDelta = Math.min(delta, MAX_FRAME_MS);
    movePlayer(frameDelta);

    const origin = renderer?.render({
      time: timestamp,
      delta: frameDelta,
      player,
      npcInRange: talkingNpcId.value ?? npcInRangeId.value
    });
    if (!origin || !labels.value) return;
    // moved by hand: going through Vue would render the component on every frame
    labels.value.style.translate = `${origin.x * scale.value}px ${origin.y * scale.value}px`;
  },
  { immediate: false }
);

onMounted(async () => {
  renderer = await createOverworldRenderer(canvas.value!);
  // the player may have left while the images were loading
  if (!canvas.value) return;
  isReady.value = true;
  loop.resume();
});
</script>

<template>
  <div
    ref="root"
    class="overworld"
    :class="{ 'is-ready': isReady }"
    :style="{ '--world-scale': scale }"
  >
    <canvas
      ref="canvas"
      class="world"
      :width="canvasSize.width"
      :height="canvasSize.height"
      :style="{ width: `${canvasSize.width * scale}px` }"
      aria-hidden="true"
    />

    <div ref="labels" class="labels">
      <button
        v-for="npc in npcs"
        :key="npc.id"
        class="npc-label"
        :class="{ 'is-in-range': npc.id === npcInRangeId }"
        :style="{ '--x': npc.x, '--y': npc.y }"
        tabindex="-1"
        :aria-label="`Talk to ${npc.name}: ${npc.destination}`"
        @click="talkTo(npc.id)"
      >
        {{ npc.destination }}
        <kbd v-if="npc.id === npcInRangeId && !talkingNpc">Space</kbd>
        <span v-if="npc.notificationsCount" class="chip">
          {{ npc.notificationsCount }}
        </span>
      </button>
    </div>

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
  background: #474a8d;
}

.world,
.labels {
  opacity: 0;
  transition: opacity 0.4s var(--ease-2);
  .is-ready > & {
    opacity: 1;
  }
}

.world {
  position: absolute;
  top: 0;
  left: 0;
  image-rendering: pixelated;
}

.labels {
  position: absolute;
  top: 0;
  left: 0;
}

.npc-label {
  --label-height: 43;
  position: absolute;
  left: calc(var(--x) * var(--world-scale) * 1px);
  top: calc((var(--y) - var(--label-height)) * var(--world-scale) * 1px);
  translate: -50% -100%;
  display: flex;
  align-items: center;
  gap: var(--size-2);
  padding: var(--size-1) var(--size-3);
  white-space: nowrap;
  font-size: var(--font-size-1);
  font-weight: var(--font-weight-6);
  color: var(--text-1);
  background: #000000aa;
  border-radius: var(--radius-pill);

  &:is(:hover, .is-in-range) {
    color: var(--primary);
  }
  &.is-in-range {
    background: #000000dd;
  }

  @screen lt-lg {
    font-size: var(--font-size-0);
  }
}

.chip {
  position: absolute;
  top: -10px;
  right: -10px;
  padding: var(--size-05) var(--size-2);
  font-size: var(--font-size-0);
  font-weight: 500;
  color: white;
  background-color: var(--red-8);
  border-radius: var(--radius-round);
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
