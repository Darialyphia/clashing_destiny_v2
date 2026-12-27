<script setup lang="ts">
import { useClientSession } from '@/auth/composables/useClientSession';
import ClientShell from '@/client-v2/components/ClientShell.vue';
import { provideUserSettings } from '@/shared/composables/useUserSettings';

// The UI revamp, next to the current client: the dot in the file name keeps it out of that client's layout.
definePage({
  name: 'ClientV2',
  meta: {
    requiresAuth: true
  }
});

provideUserSettings();
// the shell has its own notice for them
useClientSession({ areIncomingToasted: false });
</script>

<template>
  <ClientShell />
</template>
