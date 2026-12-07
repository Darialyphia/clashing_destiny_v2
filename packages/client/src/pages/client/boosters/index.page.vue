<script setup lang="ts">
import BoosterPackOpener from '@/card/components/pack/BoosterPackOpener.vue';
import BoosterPackOpenerV2 from '@/card/components/packV2/BoosterPackOpenerV2.vue';
import { config, type BoosterOpenerVersion } from '@/utils/config';

definePage({
  name: 'Boosters',
  meta: {
    requiresAuth: true,
    wrapperClass: 'page-blur'
  }
});

const route = useRoute();
const openerVersion = computed<BoosterOpenerVersion>(() => {
  const override = route.query.opener;
  if (override === 'v1' || override === 'v2') return override;
  return config.BOOSTER_OPENER_VERSION;
});
</script>

<template>
  <div class="page">
    <BoosterPackOpenerV2 v-if="openerVersion === 'v2'" />
    <BoosterPackOpener v-else />
  </div>
</template>

<style scoped lang="postcss">
.page {
  height: 100dvh;
  background-image: url('@/assets/backgrounds/main-menu-overlay.png');
  background-size: 100% 100%;
}
</style>
