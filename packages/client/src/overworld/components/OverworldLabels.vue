<script setup lang="ts">
import type { OverworldNpcId } from '../overworldMap';
import { useOverworld } from '../useOverworld';
import type { OverworldNpc } from '../useOverworldNpcs';

// its own component because it renders on every frame while the player walks
const { npcs } = defineProps<{ npcs: OverworldNpc[] }>();
const emit = defineEmits<{ talk: [id: OverworldNpcId] }>();

const { isReady, npcInRangeId, talkingNpcId, scale, origin } = useOverworld();
</script>

<template>
  <!-- the labels don't take the focus when clicked: the dialogue needs it for the action key -->
  <div
    class="labels"
    :class="{ 'is-ready': isReady }"
    :style="{
      '--world-scale': scale,
      translate: `${origin.x * scale}px ${origin.y * scale}px`
    }"
  >
    <button
      v-for="npc in npcs"
      :key="npc.id"
      class="npc-label"
      :class="{ 'is-in-range': npc.id === npcInRangeId }"
      :style="{ '--x': npc.x, '--y': npc.y }"
      tabindex="-1"
      :aria-label="`Talk to ${npc.name}: ${npc.destination}`"
      @mousedown.prevent
      @click="emit('talk', npc.id)"
    >
      {{ npc.destination }}
      <kbd v-if="npc.id === npcInRangeId && !talkingNpcId">Space</kbd>
      <span v-if="npc.notificationsCount" class="chip">
        {{ npc.notificationsCount }}
      </span>
    </button>
  </div>
</template>

<style scoped lang="postcss">
.labels {
  position: absolute;
  top: 0;
  left: 0;
  opacity: 0;
  transition: opacity 0.4s var(--ease-2);
  &.is-ready {
    opacity: 1;
  }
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

  /* extends the button over the character, down to their feet */
  &::after {
    --character-width: 28;
    content: '';
    position: absolute;
    top: 100%;
    left: 50%;
    translate: -50% 0;
    width: calc(var(--character-width) * var(--world-scale) * 1px);
    height: calc((var(--label-height) + 2) * var(--world-scale) * 1px);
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
</style>
