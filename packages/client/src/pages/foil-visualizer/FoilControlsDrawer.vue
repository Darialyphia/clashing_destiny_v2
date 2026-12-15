<script setup lang="ts">
import UiDrawer from '@/ui/components/UiDrawer.vue';
import UiSwitch from '@/ui/components/UiSwitch.vue';
import FoilSlider from './FoilSlider.vue';
import type { CardBlueprint } from '@game/engine/src/card/card-blueprint';

const isOpened = defineModel<boolean>('isOpened', { required: true });

const { foilOptions } = defineProps<{
  foilOptions: Partial<CardBlueprint['art'][string]['foil']>;
}>();

const emit = defineEmits<{
  'update:foilOption': [key: string, value: boolean | number | undefined];
}>();

const updateOption = (
  key: keyof typeof foilOptions,
  value: boolean | number | undefined
) => {
  emit('update:foilOption', key, value);
};
</script>

<template>
  <UiDrawer
    v-model:is-opened="isOpened"
    title="Foil Effects"
    position="right"
    :style="{ '--ui-drawer-size': '320px' }"
  >
    <div class="drawer-inner">
      <div class="drawer-header">
        <h2>Foil Effects</h2>
      </div>
      <div class="foil-controls">
        <label class="control-item">
          <UiSwitch
            :model-value="foilOptions.crystal"
            @update:model-value="updateOption('crystal', $event)"
          />
          <span>Crystal</span>
        </label>
        <label class="control-item">
          <UiSwitch
            :model-value="foilOptions.crystalDiamonds"
            @update:model-value="updateOption('crystalDiamonds', $event)"
          />
          <span>Crystal diamonds</span>
        </label>
        <label class="control-item">
          <UiSwitch
            :model-value="foilOptions.crystalLightning"
            @update:model-value="updateOption('crystalLightning', $event)"
          />
          <span>Crystal lightning</span>
        </label>
        <template v-if="foilOptions.crystalLightning">
          <FoilSlider
            :model-value="foilOptions.crystalLightningSpeed ?? 1"
            label="Lightning speed"
            :min="0"
            :max="4"
            :step="0.1"
            @update:model-value="updateOption('crystalLightningSpeed', $event)"
          />
          <FoilSlider
            :model-value="foilOptions.crystalLightningDistance ?? 6"
            label="Lightning distance"
            :min="0"
            :max="30"
            :step="1"
            @update:model-value="
              updateOption('crystalLightningDistance', $event)
            "
          />
        </template>
        <label class="control-item">
          <UiSwitch
            :model-value="foilOptions.crystalFlames"
            @update:model-value="updateOption('crystalFlames', $event)"
          />
          <span>Crystal flames</span>
        </label>
        <label class="control-item">
          <UiSwitch
            :model-value="foilOptions.crystalSingularity"
            @update:model-value="updateOption('crystalSingularity', $event)"
          />
          <span>Crystal singularity</span>
        </label>
        <label class="control-item">
          <UiSwitch
            :model-value="foilOptions.sheen"
            @update:model-value="updateOption('sheen', $event)"
          />
          <span>Sheen</span>
        </label>
        <label class="control-item">
          <UiSwitch
            :model-value="foilOptions.oil"
            @update:model-value="updateOption('oil', $event)"
          />
          <span>Oil</span>
        </label>
        <label class="control-item">
          <UiSwitch
            :model-value="foilOptions.brightShine"
            @update:model-value="updateOption('brightShine', $event)"
          />
          <span>Bright Shine</span>
        </label>
        <label class="control-item">
          <UiSwitch
            :model-value="foilOptions.auroraBorder"
            @update:model-value="updateOption('auroraBorder', $event)"
          />
          <span>Aurora Border</span>
        </label>
        <label class="control-item">
          <UiSwitch
            :model-value="foilOptions.crt"
            @update:model-value="updateOption('crt', $event)"
          />
          <span>CRT</span>
        </label>
        <label class="control-item">
          <UiSwitch
            :model-value="foilOptions.gradient"
            @update:model-value="updateOption('gradient', $event)"
          />
          <span>Gradient</span>
        </label>
        <label class="control-item">
          <UiSwitch
            :model-value="foilOptions.lightGradient"
            @update:model-value="updateOption('lightGradient', $event)"
          />
          <span>Light Gradient</span>
        </label>
        <label class="control-item">
          <UiSwitch
            :model-value="foilOptions.scanlines"
            @update:model-value="updateOption('scanlines', $event)"
          />
          <span>Scanlines</span>
        </label>
        <label class="control-item">
          <UiSwitch
            :model-value="foilOptions.goldenGlare"
            @update:model-value="updateOption('goldenGlare', $event)"
          />
          <span>Golden Glare</span>
        </label>
        <label class="control-item">
          <UiSwitch
            :model-value="foilOptions.glitter"
            @update:model-value="updateOption('glitter', $event)"
          />
          <span>Glitter</span>
        </label>
      </div>
    </div>
  </UiDrawer>
</template>

<style scoped lang="postcss">
.drawer-inner {
  display: flex;
  flex-direction: column;
  height: 100%;
  background: var(--surface-2);
  color: var(--text-1);
}

.drawer-header {
  padding: var(--size-4);
  border-bottom: 1px solid var(--surface-3);
}

.drawer-header h2 {
  margin: 0;
  font-size: var(--font-size-4);
}

.foil-controls {
  display: flex;
  flex-direction: column;
  gap: var(--size-3);
  padding: var(--size-4);
}

.control-item {
  display: flex;
  align-items: center;
  gap: var(--size-2);
  cursor: pointer;
  padding: var(--size-2);
  border-radius: var(--radius-2);
  transition: background 0.2s ease;
}

.control-item:hover {
  background: var(--surface-3);
}

.control-item span {
  font-size: var(--font-size-2);
  user-select: none;
}
</style>
