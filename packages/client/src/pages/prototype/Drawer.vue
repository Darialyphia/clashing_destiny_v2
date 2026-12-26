<script setup lang="ts">
import { onClickOutside } from '@vueuse/core';
import { usePrototype, type Drawer } from './usePrototype';

/** A panel that opens under the icons of the top bar, and closes with a click anywhere else. */
const { name, label } = defineProps<{ name: Drawer; label: string }>();

const { drawer } = usePrototype();
const root = useTemplateRef('root');
onClickOutside(
  root,
  () => {
    if (drawer.value === name) drawer.value = null;
  },
  { ignore: ['.tools', '.challenge-notice'] }
);
</script>

<template>
  <Transition name="drawer">
    <aside v-if="drawer === name" ref="root" class="drawer" :aria-label="label">
      <i class="px-frame px-cut" />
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
</style>
