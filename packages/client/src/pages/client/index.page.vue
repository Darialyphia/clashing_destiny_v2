<script setup lang="ts">
import { useHomeVariant } from '@/overworld/useHomeVariant';
import OverworldHome from '@/overworld/components/OverworldHome.vue';
import ClassicHome from './ClassicHome.vue';

definePage({
  name: 'ClientHome',
  meta: {
    requiresAuth: true
  }
});

const variant = useHomeVariant();
</script>

<template>
  <OverworldHome v-if="variant === 'overworld'" @leave="variant = 'classic'" />
  <ClassicHome v-else @enter-overworld="variant = 'overworld'" />
</template>
