<script setup lang="ts">
import { provideUserSettings } from '@/shared/composables/useUserSettings';
import PrototypeClient from './PrototypeClient.vue';

// A throwaway prototype of a new client: layout, navigation and feel.
// It works logged out and never writes to the backend: decks, wallet and matches are made up.
definePage({
  name: 'ClientPrototype'
});

// the sounds follow the user's volume settings (the defaults when logged out)
provideUserSettings();
</script>

<template>
  <PrototypeClient />
</template>
