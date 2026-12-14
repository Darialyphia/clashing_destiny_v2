<script setup lang="ts">
import FancyButton from '@/ui/components/FancyButton.vue';
import SettingsModal from '@/player/components/SettingsModal.vue';

const isOpened = ref(false);
</script>

<template>
  <FancyButton text="Settings" class="w-full" @click="isOpened = true" />
  <SettingsModal v-model:is-opened="isOpened" />
</template>
