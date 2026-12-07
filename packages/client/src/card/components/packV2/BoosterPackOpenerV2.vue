<script setup lang="ts">
import PackOpenerV2 from './PackOpenerV2.vue';
import { useConvexPackSource } from './useConvexPackSource';

const source = useConvexPackSource();
</script>

<template>
  <PackOpenerV2 :source="source" />
</template>
