<script setup lang="ts">
import { onClickOutside } from '@vueuse/core';
import { useBodyClass } from '@/shared/composables/useBodyClass';
import { useDrawers, type Drawer } from '../composables/useDrawers';
import { useStage } from '../composables/useStage';

/** A panel that opens under the icons of the top bar, and closes with a click anywhere else. */
const {
  name,
  label,
  isSideOnPhones = false
} = defineProps<{
  name: Drawer;
  label: string;
  /** takes the whole right side of a phone, for what needs the height */
  isSideOnPhones?: boolean;
}>();

const { isCompact } = useStage();
const isSide = computed(() => isSideOnPhones && isCompact.value);

const { drawer, close } = useDrawers();
useBodyClass('has-drawer', () => drawer.value === name);
const root = useTemplateRef('root');
onClickOutside(
  root,
  () => {
    if (drawer.value === name) close();
  },
  { ignore: ['.tools', '.challenge-notice'] }
);
</script>

<template>
  <Transition name="overlay">
    <i v-if="isSide && drawer === name" class="overlay" />
  </Transition>
  <Transition name="drawer">
    <aside
      v-if="drawer === name"
      ref="root"
      class="drawer"
      :class="{ 'is-side': isSide }"
      :aria-label="label"
    >
      <button v-if="isSide" class="close" aria-label="Close" @click="close">
        <span class="i-mdi-close" />
      </button>
      <i v-else class="px-frame px-cut" />
      <slot />
    </aside>
  </Transition>
</template>

<style scoped lang="postcss">
.drawer {
  position: absolute;
  z-index: 31;
  top: 6.25rem;
  right: 3rem;
  width: 31rem;
  /* down to Play */
  max-height: calc(100dvh - 6.25rem - 14.5rem);
  display: flex;
  flex-direction: column;
  isolation: isolate;
  filter: drop-shadow(0 1.5rem 2rem rgb(from var(--ink) r g b / 0.7));
  .is-compact & {
    max-height: calc(100dvh - 6.25rem - 1rem);
  }
}
/* over everything, the top bar included, and sized for fingers */
.overlay {
  position: absolute;
  z-index: 31;
  inset: 0;
  background: rgb(from var(--ink) r g b / 0.55);
}
.is-compact .drawer.is-side {
  --zoom: 1.4;
  zoom: var(--zoom);
  inset: 0 0 0 auto;
  max-height: none;
  background: var(--surface);
  box-shadow: inset calc(0.16rem / var(--zoom)) 0 0 var(--bronze);
}
.close {
  position: absolute;
  z-index: 1;
  top: 0.9rem;
  right: 0.8rem;
  display: grid;
  place-items: center;
  width: 3.2rem;
  height: 3.2rem;
  font-size: 1.8rem;
}
.overlay-enter-active,
.overlay-leave-active {
  transition: opacity 0.2s;
}
.overlay-enter-from,
.overlay-leave-to {
  opacity: 0;
}
.drawer-enter-active {
  transition:
    opacity 0.15s,
    translate 0.5s var(--spring);
}
.drawer-leave-active {
  transition:
    opacity 0.12s,
    translate 0.15s ease-in;
}
.drawer-enter-from,
.drawer-leave-to {
  opacity: 0;
  translate: 0 -1.5rem;
}
.drawer.is-side {
  &.drawer-enter-active {
    transition: translate 0.35s cubic-bezier(0.2, 0.9, 0.3, 1);
  }
  &.drawer-leave-active {
    transition: translate 0.18s ease-in;
  }
  /* with the messages next to it */
  &.drawer-enter-from,
  &.drawer-leave-to {
    opacity: 1;
    translate: 200%;
  }
}
</style>
