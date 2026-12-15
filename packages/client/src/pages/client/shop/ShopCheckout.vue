<script setup lang="ts">
import UiModal from '@/ui/components/UiModal.vue';
import { useSoundEffect } from '@/shared/composables/useSoundEffect';
import ShopStage from './ShopStage.vue';

/** The modal an item is bought from: its art on a stage on one side, the purchase on the other. */
const isOpened = defineModel<boolean>('isOpened', { required: true });
const {
  title,
  accent,
  celebrating = false
} = defineProps<{
  title: string;
  accent: string;
  // the purchase just went through
  celebrating?: boolean;
}>();

// the sparks flying out of the item when the purchase goes through
const BURST_SPARKS = Array.from({ length: 16 }, (_, index) => ({
  angle: (360 / 16) * index + (index % 2) * 7,
  distance: 130 + (index % 3) * 45,
  delay: (index % 4) * 35
}));

const openSound = useSoundEffect('sfx_ui_modalwindow_swoosh_enter', {
  volume: 0.6
});
watch(isOpened, opened => {
  if (opened) openSound.value?.play();
});
</script>

<template>
  <UiModal
    v-model:is-opened="isOpened"
    :title="title"
    :description="`Buy ${title}`"
    :style="{ '--ui-modal-size': '62rem' }"
  >
    <div class="checkout" :class="{ celebrating }" :style="{ '--accent': accent }">
      <button
        type="button"
        class="close-button"
        aria-label="Close"
        @click="isOpened = false"
      />

      <ShopStage
        class="showcase"
        :accent="accent"
        :intense="celebrating"
        :sparkles="celebrating ? 18 : 10"
        :seed="7"
      >
        <div class="showcase-art" :key="String(celebrating)">
          <slot name="showcase" />
        </div>
        <!-- over the art, without floating along with it -->
        <div v-if="$slots['showcase-controls']" class="showcase-controls">
          <slot name="showcase-controls" />
        </div>
        <div v-if="celebrating" class="burst" aria-hidden="true">
          <span class="burst-ring" />
          <span class="burst-ring late" />
          <span
            v-for="spark in BURST_SPARKS"
            :key="spark.angle"
            class="burst-spark"
            :style="{
              '--angle': `${spark.angle}deg`,
              '--distance': `${spark.distance}px`,
              '--delay': `${spark.delay}ms`
            }"
          />
        </div>
      </ShopStage>

      <div class="showcase-ribbons">
        <slot name="ribbons" />
      </div>

      <div class="details">
        <div class="details-body fancy-scrollbar">
          <slot />
        </div>
        <!-- what the player pays with stays in sight however long the details get -->
        <div v-if="$slots.footer" class="details-footer">
          <slot name="footer" />
        </div>
      </div>
    </div>
  </UiModal>
</template>

<style scoped lang="postcss">
.checkout {
  --pixel-scale: 1;
  position: relative;
  display: grid;
  grid-template-columns: minmax(0, 26rem) minmax(0, 1fr);
  grid-template-rows: minmax(0, 1fr);
  min-height: min(34rem, calc(100dvh - var(--size-8)));
  max-height: calc(100dvh - var(--size-8));
  padding: 16px;
  border-image-source: url('@/assets/shop/offer-frame-featured.png');
  border-image-slice: 10 fill;
  border-image-width: 20px;
  image-rendering: pixelated;
  color: var(--text-1);
  filter: drop-shadow(0 20px 40px #000c)
    drop-shadow(0 0 30px color-mix(in srgb, var(--accent) 30%, transparent));

  @screen lt-md {
    grid-template-columns: minmax(0, 1fr);
    grid-template-rows: auto minmax(0, 1fr);
    min-height: 0;
  }
}

.close-button {
  position: absolute;
  z-index: 5;
  top: -12px;
  right: -12px;
  width: 39px;
  height: 39px;
  background: url('@/assets/ui/button-close.png') no-repeat center;
  image-rendering: pixelated;
  transition: filter 0.2s var(--ease-2);
  &:hover,
  &:focus-visible {
    filter: brightness(1.3);
  }
}

.showcase {
  min-height: 100%;
  box-shadow:
    inset 0 0 0 2px #0008,
    inset 0 -40px 60px -30px #000a;
  @screen lt-md {
    min-height: 0;
    height: clamp(150px, 28dvh, 260px);
    container: showcase / size;
  }
}

/* short phones: shrink the art to the stage (zoom, as the purchase pop animates scale) */
@container showcase (max-height: 239px) {
  .showcase-art {
    padding: var(--size-2);
    zoom: 0.8;
  }
}

@container showcase (max-height: 189px) {
  .showcase-art {
    zoom: 0.65;
  }
}

.showcase-art {
  display: grid;
  place-items: center;
  padding: var(--size-5);
  animation: art-float 3.6s var(--ease-in-out-2) infinite alternate;

  .celebrating & {
    animation:
      art-pop 0.7s var(--ease-spring-4),
      art-float 3.6s var(--ease-in-out-2) 0.7s infinite alternate;
  }
}

.showcase-art,
.showcase-controls {
  grid-area: 1 / 1;
}

.showcase-controls {
  align-self: stretch;
  justify-self: stretch;
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-inline: -1.5rem;
  /* the art under it stays tiltable, the controls put in it take the pointer back */
  pointer-events: none;
}

.burst {
  position: absolute;
  left: 50%;
  top: 50%;
  width: 0;
  height: 0;
  pointer-events: none;
}

.burst-ring {
  position: absolute;
  width: 48px;
  height: 48px;
  translate: -50% -50%;
  border: 3px solid color-mix(in srgb, var(--accent) 50%, white);
  border-radius: 50%;
  box-shadow:
    0 0 24px var(--accent),
    inset 0 0 18px var(--accent);
  opacity: 0;
  animation: burst-ring 0.8s var(--ease-out-3) forwards;
  &.late {
    animation-delay: 0.15s;
  }
}

.burst-spark {
  --_size: 27px;
  position: absolute;
  width: var(--_size);
  height: var(--_size);
  margin: calc(var(--_size) / -2) 0 0 calc(var(--_size) / -2);
  background-image: url('@/assets/shop/sparkle.png');
  background-size: calc(var(--_size) * 8) var(--_size);
  background-position-x: calc(var(--_size) * -3);
  image-rendering: pixelated;
  opacity: 0;
  animation: burst-fly 0.9s var(--ease-out-4) var(--delay) forwards;
}

@keyframes burst-ring {
  from {
    scale: 0.3;
    opacity: 1;
  }
  to {
    scale: 9;
    opacity: 0;
  }
}

@keyframes burst-fly {
  0% {
    opacity: 1;
    transform: rotate(var(--angle)) translateX(0) scale(0.6);
  }
  65% {
    opacity: 1;
  }
  100% {
    opacity: 0;
    transform: rotate(var(--angle)) translateX(var(--distance)) scale(1);
  }
}

.showcase-ribbons {
  position: absolute;
  z-index: 4;
  top: 32px;
  left: 2px;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: var(--size-1);
  &:empty {
    display: none;
  }
}

.details {
  display: flex;
  flex-direction: column;
  min-height: 0;
}

.details-body {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: var(--size-4);
  min-height: 0;
  overflow-y: auto;
  padding: var(--size-5) var(--size-6) var(--size-4);
  @screen lt-md {
    padding: var(--size-4) var(--size-2) var(--size-3);
  }
}

.details-footer {
  display: grid;
  gap: var(--size-3);
  padding: var(--size-3) var(--size-6) var(--size-4);
  border-top: 1px solid hsl(var(--color-primary-hsl) / 0.18);
  background: linear-gradient(to top, #0005, transparent);
  box-shadow: 0 -14px 18px -14px #000c;
  @screen lt-md {
    padding: var(--size-3) var(--size-2) var(--size-2);
  }
}

/*
 * --- the purchase side, filled by the modals ---
 * :slotted() rules don't survive nested `&` selectors, so they are all written flat.
 */
:slotted(.eyebrow) {
  display: block;
  color: var(--primary);
  font-size: var(--font-size-00);
  font-weight: var(--font-weight-8);
  letter-spacing: 0.16em;
  text-transform: uppercase;
}

:slotted(.title) {
  margin: var(--size-1) 0 0;
  font-family: 'Lato', sans-serif;
  font-size: var(--font-size-6);
  font-weight: var(--font-weight-9);
  line-height: 1.15;
  --dual-text-stroke: 4px;
  --top-color: #fff6d8;
  --bottom-color: #e2b860;
}

:slotted(.description) {
  margin: var(--size-2) 0 0;
  color: var(--text-2);
  line-height: 1.5;
}

:slotted(.section-title) {
  display: flex;
  align-items: center;
  gap: var(--size-2);
  margin: 0 0 var(--size-2);
  color: var(--text-3);
  font-size: var(--font-size-00);
  font-weight: var(--font-weight-8);
  letter-spacing: 0.14em;
  text-transform: uppercase;
}

:slotted(.section-title)::after {
  content: '';
  flex: 1;
  height: 1px;
  background: linear-gradient(
    to right,
    hsl(var(--color-primary-hsl) / 0.35),
    transparent
  );
}

:slotted(.contents) {
  display: grid;
  gap: var(--size-2);
  margin: 0;
  padding: 0;
  list-style: none;
}

:slotted(.content-line) {
  display: flex;
  align-items: center;
  gap: var(--size-2);
  padding: var(--size-1) var(--size-3) var(--size-1) var(--size-1);
  border: 1px solid hsl(var(--color-primary-hsl) / 0.15);
  background: linear-gradient(
    to right,
    hsl(var(--color-primary-hsl) / 0.1),
    transparent
  );
  font-weight: var(--font-weight-6);
}

:slotted(.content-icon) {
  width: 32px;
  height: 32px;
}

:slotted(.content-icon.glyph) {
  color: var(--primary);
  filter: drop-shadow(0 0 6px hsl(var(--color-primary-hsl) / 0.5));
}

:slotted(.content-quantity) {
  color: var(--primary);
  font-weight: var(--font-weight-9);
}

:slotted(.pay-options) {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(10rem, 1fr));
  gap: var(--size-2);
}

:slotted(.pay-option) {
  display: flex;
  align-items: center;
  gap: var(--size-2);
  padding: var(--size-2) var(--size-3);
  border: 2px solid hsl(var(--color-primary-hsl) / 0.2);
  background: #0006;
  text-align: start;
  transition:
    border-color 0.2s var(--ease-2),
    background 0.2s var(--ease-2),
    box-shadow 0.2s var(--ease-2);
}

:slotted(.pay-option:hover) {
  border-color: hsl(var(--color-primary-hsl) / 0.5);
}

:slotted(.pay-option.selected) {
  border-color: var(--primary);
  background: linear-gradient(
    to bottom,
    hsl(var(--color-primary-hsl) / 0.22),
    hsl(var(--color-primary-hsl) / 0.06)
  );
  box-shadow:
    0 0 14px hsl(var(--color-primary-hsl) / 0.3),
    inset 0 0 10px hsl(var(--color-primary-hsl) / 0.15);
}

:slotted(.pay-option-text) {
  display: grid;
  line-height: 1.25;
}

:slotted(.pay-option-name) {
  font-weight: var(--font-weight-8);
}

:slotted(.pay-option-balance) {
  color: var(--text-3);
  font-size: var(--font-size-00);
}

:slotted(.pay-option.short .pay-option-balance) {
  color: var(--red-5);
}

:slotted(.stepper) {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: var(--size-2);
}

:slotted(.step) {
  display: grid;
  place-items: center;
  width: 40px;
  height: 40px;
  border: 2px solid hsl(var(--color-primary-hsl) / 0.6);
  background: linear-gradient(to bottom, #3a2a1a, #1a120c);
  color: var(--primary);
  font-size: var(--font-size-3);
  box-shadow:
    inset 0 2px 0 #fff2,
    0 3px 0 #0008;
  transition:
    filter 0.15s var(--ease-2),
    translate 0.1s var(--ease-2);
}

:slotted(.step:hover:not(:disabled)) {
  filter: brightness(1.4);
}

:slotted(.step:active:not(:disabled)) {
  translate: 0 2px;
  box-shadow:
    inset 0 2px 0 #fff2,
    0 1px 0 #0008;
}

:slotted(.step:disabled),
:slotted(.max-button:disabled) {
  opacity: 0.35;
  cursor: not-allowed;
}

:slotted(.stepper-value) {
  min-width: 3ch;
  font-size: var(--font-size-5);
  font-weight: var(--font-weight-9);
  text-align: center;
  --dual-text-stroke: 4px;
}

:slotted(.max-button) {
  padding: var(--size-1) var(--size-3);
  border: 1px solid hsl(var(--color-primary-hsl) / 0.5);
  color: var(--primary);
  font-size: var(--font-size-0);
  font-weight: var(--font-weight-8);
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

:slotted(.max-button:hover:not(:disabled)) {
  background: hsl(var(--color-primary-hsl) / 0.15);
}

:slotted(.stepper-hint) {
  color: var(--text-3);
  font-size: var(--font-size-00);
}

:slotted(.receipt) {
  display: grid;
  gap: var(--size-2);
  margin: 0;
  padding: var(--size-3) var(--size-4);
  border: 1px solid hsl(var(--color-primary-hsl) / 0.2);
  background:
    linear-gradient(to bottom, #0000, #0006),
    repeating-linear-gradient(to bottom, #fff0 0 3px, #ffffff05 3px 4px);
}

:slotted(.receipt:empty) {
  display: none;
}

:slotted(.receipt-row) {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--size-4);
  color: var(--text-2);
}

:slotted(.receipt-row dd) {
  margin: 0;
}

:slotted(.receipt-row.total) {
  padding-block: var(--size-2);
  border-block: 1px dashed hsl(var(--color-primary-hsl) / 0.25);
  color: var(--text-1);
  font-size: var(--font-size-3);
  font-weight: var(--font-weight-8);
}

:slotted(.free) {
  font-size: var(--font-size-6);
  font-weight: var(--font-weight-9);
  --top-color: #e8ffd9;
  --bottom-color: #6fd58a;
  --dual-text-stroke: 5px;
}

:slotted(.shortfall) {
  display: grid;
  gap: var(--size-2);
  padding: var(--size-3);
  border: 1px solid hsl(0 80% 60% / 0.4);
  background: hsl(0 80% 30% / 0.15);
}

:slotted(.shortfall-text) {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: var(--size-2);
  margin: 0;
  color: var(--red-3);
  font-weight: var(--font-weight-7);
}

:slotted(.gem-pack-suggestion) {
  display: flex;
  align-items: center;
  gap: var(--size-3);
  width: 100%;
  padding: var(--size-2) var(--size-3) var(--size-2) var(--size-2);
  border: 2px solid hsl(330 80% 60% / 0.6);
  background: linear-gradient(
    to right,
    hsl(330 70% 35% / 0.55),
    hsl(280 60% 20% / 0.4)
  );
  box-shadow: 0 0 18px hsl(330 80% 60% / 0.25);
  text-align: start;
  transition:
    filter 0.2s var(--ease-2),
    box-shadow 0.2s var(--ease-2);
}

:slotted(.gem-pack-suggestion:hover:not(:disabled)) {
  filter: brightness(1.2);
  box-shadow: 0 0 26px hsl(330 80% 60% / 0.5);
}

:slotted(.gem-pack-suggestion:disabled) {
  cursor: wait;
}

:slotted(.suggestion-art) {
  width: 54px;
  height: 54px;
  image-rendering: pixelated;
}

:slotted(.suggestion-text) {
  display: grid;
  flex: 1;
  line-height: 1.3;
}

:slotted(.suggestion-name) {
  font-weight: var(--font-weight-8);
}

:slotted(.suggestion-bonus) {
  color: hsl(330 100% 82%);
  font-size: var(--font-size-00);
  font-weight: var(--font-weight-8);
  text-transform: uppercase;
  letter-spacing: 0.08em;
}

:slotted(.suggestion-price) {
  padding: var(--size-1) var(--size-3);
  border: 1px solid #ffe9a855;
  background: #0007;
  color: #ffe9a8;
  font-weight: var(--font-weight-9);
  white-space: nowrap;
}

:slotted(.all-packs-link) {
  justify-self: start;
  color: var(--text-2);
  font-size: var(--font-size-0);
  text-decoration: underline;
}

:slotted(.all-packs-link:hover) {
  color: var(--primary);
}

:slotted(.cta) {
  display: flex;
  justify-content: flex-end;
}

:slotted(.note) {
  margin: 0;
  color: var(--text-3);
  font-size: var(--font-size-00);
  text-align: end;
}

:slotted(.success) {
  display: flex;
  flex-direction: column;
  gap: var(--size-4);
  margin-block: auto;
  animation: success-enter 0.5s var(--ease-out-3) 0.15s backwards;
}

:slotted(.actions) {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: flex-end;
  gap: var(--size-3);
  animation: success-enter 0.5s var(--ease-out-3) 0.25s backwards;
}

@screen lt-md {
  :slotted(.title) {
    font-size: var(--font-size-5);
  }

  /* art on the left, name then price stacked on the right */
  :slotted(.gem-pack-suggestion) {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr);
    column-gap: var(--size-2);
    row-gap: var(--size-1);
  }

  :slotted(.suggestion-art) {
    grid-row: span 2;
    width: 44px;
    height: 44px;
  }

  :slotted(.suggestion-price) {
    justify-self: start;
  }
}

@keyframes success-enter {
  from {
    opacity: 0;
    translate: 24px 0;
  }
}

@keyframes art-float {
  from {
    translate: 0 4px;
  }
  to {
    translate: 0 -4px;
  }
}

@keyframes art-pop {
  0% {
    scale: 0.6;
    filter: brightness(3);
  }
  60% {
    scale: 1.12;
    filter: brightness(1.4);
  }
  100% {
    scale: 1;
    filter: brightness(1);
  }
}

@media (prefers-reduced-motion: reduce) {
  .showcase-art {
    animation: none !important;
  }
  .burst {
    display: none;
  }
}
</style>
