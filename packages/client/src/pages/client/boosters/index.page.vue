<script setup lang="ts">
import BoosterPackOpener from '@/card/components/pack/BoosterPackOpener.vue';

definePage({
  name: 'Boosters',
  meta: {
    requiresAuth: true,
    wrapperClass: 'page-blur'
  }
});
</script>

<template>
  <div class="page">
    <BoosterPackOpener />
  </div>
</template>

<style scoped lang="postcss">
.page {
  height: 100dvh;
  background-image: url('@/assets/backgrounds/main-menu-overlay.png');
  background-size: 100% 100%;
}
</style>
