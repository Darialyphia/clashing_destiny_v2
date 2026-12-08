<script setup lang="ts">
import {
  ToastRoot,
  ToastTitle,
  ToastDescription,
  ToastViewport,
  ToastClose,
  ToastAction
} from 'reka-ui';
import { Icon } from '@iconify/vue';
import FancyButton from './FancyButton.vue';
import {
  useToast,
  type ToastItem,
  type ToastVariant
} from '../composables/useToast';

const { toasts, remove } = useToast();

const defaultIcons: Record<ToastVariant, string> = {
  success: 'game-icons:check-mark',
  error: 'game-icons:cancel',
  info: 'game-icons:info'
};

const getIcon = (toast: ToastItem) => toast.icon ?? defaultIcons[toast.variant];

// reka pauses a toast's timer while the viewport is hovered or focused, the timer bar follows it
const pausedIds = ref(new Set<number>());
const setPaused = (id: number, isPaused: boolean) => {
  if (isPaused) pausedIds.value.add(id);
  else pausedIds.value.delete(id);
};
</script>

<template>
  <ToastRoot
    v-for="toast in toasts"
    :key="toast.id"
    class="ui-toast"
    :class="[`is-${toast.variant}`, { 'is-paused': pausedIds.has(toast.id) }]"
    :style="{ '--ui-toast-duration': `${toast.duration}ms` }"
    :duration="toast.duration"
    :open="toast.open"
    @pause="setPaused(toast.id, true)"
    @resume="setPaused(toast.id, false)"
    @update:open="
      opened => {
        if (!opened) {
          remove(toast.id);
          pausedIds.delete(toast.id);
        }
      }
    "
  >
    <div class="ui-toast-crest" aria-hidden="true">
      <Icon :icon="getIcon(toast)" class="ui-toast-icon" />
    </div>

    <div class="ui-toast-body">
      <ToastTitle class="ui-toast-title">{{ toast.title }}</ToastTitle>
      <ToastDescription v-if="toast.description" class="ui-toast-description">
        {{ toast.description }}
      </ToastDescription>
      <div v-if="toast.actions.length" class="ui-toast-actions">
        <ToastAction
          v-for="(action, index) in toast.actions"
          :key="action.label"
          :alt-text="action.label"
          as-child
        >
          <FancyButton
            size="xs"
            :text="action.label"
            :variant="action.variant ?? (index === 0 ? 'primary' : 'info')"
            @click="action.onClick"
          />
        </ToastAction>
      </div>
    </div>

    <ToastClose class="ui-toast-close" aria-label="Dismiss" />

    <div
      v-if="Number.isFinite(toast.duration)"
      class="ui-toast-timer"
      aria-hidden="true"
    />
  </ToastRoot>

  <ToastViewport class="ui-toast-viewport" />
</template>

<style lang="postcss">
.ui-toast-viewport {
  --viewport-padding: var(--size-5);
  position: fixed;
  bottom: 0;
  right: 0;
  display: flex;
  flex-direction: column;
  padding: var(--viewport-padding);
  gap: var(--size-3);
  width: 420px;
  max-width: 100vw;
  margin: 0;
  list-style: none;
  z-index: 2147483647;
  outline: none;
}

.ui-toast {
  --_accent: var(--primary);
  --_accent-glow: hsl(var(--color-primary-hsl) / 0.35);
  --_title-gradient: linear-gradient(#efef9f, #efef9f 50%, #d7ad42 50%);

  position: relative;
  display: grid;
  grid-template-columns: auto 1fr auto;
  align-items: center;
  column-gap: var(--size-4);
  padding: var(--size-3) var(--size-3) var(--size-4) var(--size-5);
  overflow: hidden;

  background:
    radial-gradient(
      circle at 0% 50%,
      var(--_accent-glow),
      transparent 55%
    ),
    var(--fancy-bg);
  border: var(--fancy-border);
  box-shadow:
    0 8px 20px 4px rgba(0, 0, 0, 0.45),
    0 0 18px -4px var(--_accent-glow),
    inset 0 0 10px 5px rgba(0, 0, 0, 0.5);

  &.is-success {
    --_accent: var(--green-5);
    --_accent-glow: hsl(var(--green-5-hsl) / 0.35);
  }

  &.is-error {
    --_accent: var(--red-6);
    --_accent-glow: hsl(var(--red-6-hsl) / 0.4);
    --_title-gradient: linear-gradient(#fcfcfc, #fcfcfc 50%, #ff9da3 50%);
  }

  /* accent edge */
  &::before {
    content: '';
    position: absolute;
    inset-block: 0;
    left: 0;
    width: 4px;
    background: linear-gradient(
      transparent,
      var(--_accent) 20%,
      var(--_accent) 80%,
      transparent
    );
  }

  /* shine sweeping across on arrival */
  &::after {
    content: '';
    position: absolute;
    inset: 0;
    pointer-events: none;
    background: linear-gradient(
      100deg,
      transparent 35%,
      hsl(var(--color-primary-hsl) / 0.25) 50%,
      transparent 65%
    );
    transform: translateX(-100%);
  }

  &[data-state='open'] {
    animation: ui-toast-in 0.45s var(--ease-spring-3);

    &::after {
      animation: ui-toast-shine 0.9s 0.25s var(--ease-out-3);
    }

    .ui-toast-crest {
      animation: ui-toast-crest-in 0.5s 0.15s var(--ease-spring-4) backwards;
    }
  }

  &[data-state='closed'] {
    animation: ui-toast-out 0.25s var(--ease-in-2) forwards;
  }

  &[data-swipe='move'] {
    transform: translateX(var(--reka-toast-swipe-move-x));
  }

  &[data-swipe='cancel'] {
    transform: translateX(0);
    transition: transform 0.2s var(--ease-out-3);
  }

  &[data-swipe='end'] {
    animation: ui-toast-swipe-out 0.2s ease-out forwards;
  }
}

.ui-toast-crest {
  display: grid;
  place-items: center;
  width: 38px;
  aspect-ratio: 1;
  rotate: 45deg;
  background: radial-gradient(
    circle at 30% 30%,
    color-mix(in srgb, var(--_accent) 55%, white),
    var(--_accent) 45%,
    color-mix(in srgb, var(--_accent) 40%, black)
  );
  border: solid var(--border-size-2) var(--primary);
  box-shadow:
    0 0 12px 2px var(--_accent-glow),
    inset 0 0 4px 1px rgba(0, 0, 0, 0.5);
}

.ui-toast-icon {
  rotate: -45deg;
  font-size: var(--font-size-4);
  color: white;
  filter: drop-shadow(0 2px 0 rgba(0, 0, 0, 0.6));

  /* white is lost on the gold crest */
  .is-info & {
    color: var(--primary-darker);
    filter: drop-shadow(0 1px 0 hsl(0 0% 100% / 0.5));
  }
}

.ui-toast-body {
  display: grid;
  gap: var(--size-1);
  min-width: 0;
}

.ui-toast-title {
  font-family: 'Cinzel Decorative', serif;
  font-weight: var(--font-weight-9);
  font-size: var(--font-size-2);
  line-height: 1.2;
  color: transparent;
  background: var(--_title-gradient);
  background-clip: text;
  filter: drop-shadow(0 2px 0 rgba(0, 0, 0, 0.8));
  overflow-wrap: anywhere;
}

.ui-toast-description {
  color: var(--text-2);
  font-size: var(--font-size-0);
}

.ui-toast-actions {
  display: flex;
  gap: var(--size-2);
  margin-top: var(--size-2);
}

.ui-toast-close {
  align-self: start;
  width: 39px;
  aspect-ratio: 1;
  background: url('@/assets/ui/button-close.png') no-repeat center center;
  scale: 0.8;
  opacity: 0.7;
  transition:
    opacity 0.2s,
    filter 0.2s;

  &:hover {
    opacity: 1;
    filter: brightness(1.5);
  }
}

.ui-toast-timer {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  height: 3px;
  background: linear-gradient(90deg, var(--primary-dark), var(--_accent));
  box-shadow: 0 0 6px var(--_accent-glow);
  transform-origin: left;
  animation: ui-toast-timer var(--ui-toast-duration) linear forwards;

  .ui-toast.is-paused & {
    animation-play-state: paused;
  }
}

@keyframes ui-toast-in {
  from {
    opacity: 0;
    transform: translateX(calc(100% + var(--viewport-padding))) scale(0.9);
  }
  to {
    opacity: 1;
    transform: translateX(0) scale(1);
  }
}

@keyframes ui-toast-out {
  from {
    opacity: 1;
    transform: translateX(0) scale(1);
  }
  to {
    opacity: 0;
    transform: translateX(30%) scale(0.9);
  }
}

@keyframes ui-toast-swipe-out {
  from {
    transform: translateX(var(--reka-toast-swipe-end-x));
  }
  to {
    transform: translateX(calc(100% + var(--viewport-padding)));
  }
}

@keyframes ui-toast-shine {
  from {
    transform: translateX(-100%);
  }
  to {
    transform: translateX(100%);
  }
}

@keyframes ui-toast-crest-in {
  from {
    scale: 0;
    rotate: -135deg;
  }
  to {
    scale: 1;
    rotate: 45deg;
  }
}

@keyframes ui-toast-timer {
  from {
    transform: scaleX(1);
  }
  to {
    transform: scaleX(0);
  }
}

@media (prefers-reduced-motion: reduce) {
  .ui-toast,
  .ui-toast::after,
  .ui-toast .ui-toast-crest {
    animation-duration: 0.01ms !important;
  }
}
</style>
