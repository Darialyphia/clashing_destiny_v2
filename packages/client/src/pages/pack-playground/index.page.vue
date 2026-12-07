<script setup lang="ts">
import { RARITIES } from '@game/engine/src/card/card.enums';
import { CARDS_DICTIONARY } from '@game/engine/src/card/sets';
import PackOpenerV2 from '@/card/components/packV2/PackOpenerV2.vue';
import {
  createFakePackSource,
  type FakePackConfig
} from '@/card/components/packV2/fakePackSource';
import type { PackOpener } from '@/card/components/packV2/usePackOpener';
import type { PackAudio } from '@/card/components/packV2/audio/packAudio';
import { provideUserSettings } from '@/shared/composables/useUserSettings';
import PlaygroundControls from './PlaygroundControls.vue';
import { PACK_RARITIES } from './playgroundPresets';

// Development only: the route is left out of production builds (see vite.config.ts).
definePage({
  name: 'PackPlayground'
});

// the cards' sounds follow the user's volume settings (the defaults when logged out)
provideUserSettings();

const pool = Object.values(CARDS_DICTIONARY).filter(
  card => card.collectable && PACK_RARITIES.includes(card.rarity)
);

const config = ref<FakePackConfig>({
  slots: [
    { rarity: RARITIES.LEGENDARY, isFoil: true },
    { rarity: RARITIES.COMMON, isFoil: false },
    { rarity: RARITIES.RARE, isFoil: false },
    { rarity: RARITIES.COMMON, isFoil: false },
    { rarity: RARITIES.EPIC, isFoil: false },
    { rarity: RARITIES.COMMON, isFoil: false },
    { rarity: RARITIES.COMMON, isFoil: true },
    { rarity: RARITIES.RARE, isFoil: false }
  ],
  reroll: { rarity: RARITIES.LEGENDARY, isFoil: true },
  openDelayMs: 400,
  openFails: false,
  rerollDelayMs: 400,
  rerollFails: false
});

// read on every call: edits in the controls apply to the next opening
const source = createFakePackSource(config.value, { pool });
const isReducedMotionForced = ref(false);

const openerRef = useTemplateRef<InstanceType<typeof PackOpenerV2>>('opener');
const opener = computed<PackOpener | undefined>(() => openerRef.value?.opener);
const audio = computed<PackAudio | undefined>(() => openerRef.value?.audio);
</script>

<template>
  <div class="pack-playground">
    <PackOpenerV2
      ref="opener"
      :source="source"
      :force-reduced-motion="isReducedMotionForced"
    />
    <PlaygroundControls
      v-if="opener && audio"
      v-model:is-reduced-motion-forced="isReducedMotionForced"
      v-model:config="config"
      :pool="pool"
      :opener="opener"
      :audio="audio"
    />
  </div>
</template>

<style scoped lang="postcss">
.pack-playground {
  position: fixed;
  inset: 0;
}
</style>
