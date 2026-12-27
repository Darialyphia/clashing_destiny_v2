<script setup lang="ts">
import '@/client-v2/client-v2.css';
import './battle.css';
import { provideBattleStage } from './useBattleStage';

/** All of its parent, that it fits the board into: everything on it is sized in units (--u) that follow it. */
const { isPhonePreview = false, hasNotch = false } = defineProps<{
  /** a phone, however large it's drawn */
  isPhonePreview?: boolean;
  /** as if the screen had one, on both sides */
  hasNotch?: boolean;
}>();
const { unit, isPhone } = provideBattleStage(
  useTemplateRef<HTMLElement>('stage'),
  toRef(() => isPhonePreview)
);

// under the notch too: the other pages aren't made for it
const viewport = document.querySelector('meta[name="viewport"]');
const initialViewport = viewport?.getAttribute('content') ?? '';
viewport?.setAttribute('content', `${initialViewport}, viewport-fit=cover`);
onUnmounted(() => viewport?.setAttribute('content', initialViewport));
</script>

<template>
  <div ref="stage" class="stage">
    <div
      v-if="unit"
      class="battle"
      :class="{ 'is-phone': isPhone, 'has-notch': hasNotch }"
      :style="{ '--u': `${unit}px`, '--rem': `${unit * 16}px` }"
    >
      <slot />
    </div>
  </div>
</template>

<style scoped lang="postcss">
.stage {
  position: absolute;
  inset: 0;
}
.battle {
  --safe-left: env(safe-area-inset-left, 0px);
  --safe-right: env(safe-area-inset-right, 0px);
  &.has-notch {
    --safe-left: calc(var(--u) * 47);
    --safe-right: calc(var(--u) * 47);
  }
}
</style>
