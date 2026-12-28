<script setup lang="ts">
import { loadScene, useScene } from '@/client-v2/composables/useScene';
import { SCENE_IDS, SCENES } from '@/client-v2/scenes';

/** Changes the place behind the menus. */
const { sceneId, neighbor, stepScene } = useScene();

// the next click changes the scene at once
const preload = () => {
  loadScene(neighbor(-1));
  loadScene(neighbor(1));
};
const step = (offset: number) => {
  stepScene(offset);
  preload();
};
</script>

<template>
  <div
    class="scene-switcher"
    role="group"
    aria-label="Scene"
    data-in="left"
    style="--i: 4"
    @pointerenter="preload"
    @focusin="preload"
  >
    <button aria-label="Previous scene" @click="step(-1)">
      <span class="i-mdi-chevron-left" />
    </button>
    <!-- all the names are there, on top of one another: the arrows stand around the longest one -->
    <span class="names" aria-live="polite">
      <span
        v-for="id in SCENE_IDS"
        :key="id"
        :class="{ 'is-current': id === sceneId }"
        :aria-hidden="id !== sceneId"
      >
        {{ SCENES[id].name }}
      </span>
    </span>
    <button aria-label="Next scene" @click="step(1)">
      <span class="i-mdi-chevron-right" />
    </button>
  </div>
</template>

<style scoped lang="postcss">
.scene-switcher {
  position: absolute;
  left: 3rem;
  bottom: 2.75rem;
  display: flex;
  align-items: center;
  text-shadow: 0 0.12rem 0.5rem var(--ink);
}
button {
  display: grid;
  place-items: center;
  width: 3rem;
  height: 3rem;
  padding: 0;
  font-size: 2.2rem;
  color: var(--gold);
  filter: drop-shadow(0 0.12rem 0.3rem var(--ink));
  transition:
    translate 0.4s var(--spring),
    color 0.2s;
  &:hover {
    color: white;
    &:first-of-type {
      translate: -0.25rem;
    }
    &:last-of-type {
      translate: 0.25rem;
    }
  }
  &:active {
    scale: 0.9;
  }
}
.names {
  display: grid;
  padding-inline: 0.4rem;
  font: 700 1.6rem/1 var(--display);
  text-align: center;
  white-space: nowrap;
  > * {
    grid-area: 1 / 1;
    opacity: 0;
    transition: opacity 0.3s;
    &.is-current {
      opacity: 1;
    }
  }
}

/* no room left under the tiles: next to them, with arrows that a finger can hit */
.is-compact .scene-switcher {
  left: 35.5rem;
  bottom: 0.2rem;
  button {
    width: 4rem;
    height: 4rem;
  }
}
</style>
