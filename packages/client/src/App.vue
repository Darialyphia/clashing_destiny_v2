<script setup lang="ts">
import { TooltipProvider, ToastProvider } from 'reka-ui';
import { provideAuth } from './auth/composables/useAuth';
import SVGFilters from './game/components/SVGFilters.vue';
import UiToaster from './ui/components/UiToaster.vue';
import { provideToast } from './ui/composables/useToast';
import AppUpdateGate from './app-update/AppUpdateGate.vue';
import RotateDeviceOverlay from './client-v2/components/RotateDeviceOverlay.vue';

provideAuth();
provideToast();
</script>

<template>
  <!-- <div v-if="!loaded">Loading...</div> -->
  <div>
    <!-- has to come first: only what is after it can be clicked through it -->
    <div class="window-drag-area" />
    <AppUpdateGate>
      <SVGFilters />
      <ToastProvider :duration="1200" swipe-direction="right">
        <TooltipProvider :delay-duration="400">
          <router-view />
        </TooltipProvider>
        <UiToaster />
      </ToastProvider>
      <div id="card-portal"></div>
      <div id="card-actions-portal"></div>
      <div id="tooltip-portal"></div>
    </AppUpdateGate>
    <RotateDeviceOverlay />
  </div>
</template>

<style scoped>
#card-portal {
  position: fixed;
  z-index: 10;
  top: 0;
  left: 0;
}
#tooltip-portal {
  position: fixed;
  z-index: 11;
  top: 0;
  left: 0;
}

.slide-left-enter-active,
.slide-left-leave-active,
.slide-right-enter-active,
.slide-right-leave-active {
  transition: all 0.2s ease;
}

.slide-right-enter-from {
  transform: translateX(-25%) scale(0.75);
  opacity: 0;
}

.slide-right-leave-to {
  transform: translateX(25%) scale(0.75);
  opacity: 0;
}

.slide-left-enter-from {
  transform: translateX(25%) scale(0.75);
  opacity: 0;
}

.slide-left-leave-to {
  transform: translateX(-25%) scale(0.75);
  opacity: 0;
}
</style>
