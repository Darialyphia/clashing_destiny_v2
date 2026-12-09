<script setup lang="ts">
import { SliderRange, SliderRoot, SliderThumb, SliderTrack } from 'reka-ui';
import UiModal from '@/ui/components/UiModal.vue';
import FancyButton from '@/ui/components/FancyButton.vue';
import { useUserSettings } from '@/shared/composables/useUserSettings';

const isOpened = defineModel<boolean>('isOpened', { required: true });

const { settings, save } = useUserSettings();
</script>

<template>
  <UiModal
    v-model:is-opened="isOpened"
    title="Settings"
    description="Edit your settings"
    :style="{ '--ui-modal-size': 'var(--size-sm)' }"
  >
    <div class="settings surface">
      <h2>Settings</h2>

      <section>
        <h3>Sound</h3>
        <label class="volume">
          <span>Sound effects</span>
          <SliderRoot
            v-model="settings.sound.sfxVolume"
            :min="0"
            :max="100"
            :step="1"
            class="slider"
            @value-commit="save"
          >
            <SliderTrack class="slider-track">
              <SliderRange class="slider-range" />
            </SliderTrack>
            <SliderThumb class="slider-thumb" aria-label="Sound effects volume" />
          </SliderRoot>
          <span class="volume-value">{{ settings.sound.sfxVolume[0] }}</span>
        </label>
      </section>

      <footer>
        <FancyButton text="Close" @click="isOpened = false" />
      </footer>
    </div>
  </UiModal>
</template>

<style scoped lang="postcss">
.settings {
  display: flex;
  flex-direction: column;
  gap: var(--size-5);
}

h2 {
  font-size: var(--font-size-4);
  text-align: center;
}

h3 {
  font-size: var(--font-size-2);
  font-weight: var(--font-weight-6);
  color: var(--orange-2);
  margin-bottom: var(--size-3);
}

.volume {
  display: grid;
  grid-template-columns: auto 1fr 3ch;
  align-items: center;
  gap: var(--size-4);
}

.volume-value {
  text-align: right;
  font-variant-numeric: tabular-nums;
}

footer {
  display: flex;
  justify-content: center;
}

.slider {
  position: relative;
  display: flex;
  align-items: center;
  user-select: none;
  touch-action: none;
  height: 20px;
}

.slider-track {
  background-color: var(--gray-7);
  position: relative;
  flex-grow: 1;
  border-radius: var(--radius-pill);
  height: 3px;
}

.slider-range {
  position: absolute;
  background-color: white;
  border-radius: var(--radius-pill);
  height: 100%;
}

.slider-thumb {
  display: block;
  width: var(--size-4);
  height: var(--size-4);
  background-color: white;
  border-radius: var(--radius-3);
  &:hover {
    background-color: var(--primary);
  }
  &:focus {
    outline: none;
    box-shadow: 0 0 0 5px var(--primary-dark);
  }
}
</style>
