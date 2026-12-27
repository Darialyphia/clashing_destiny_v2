<script setup lang="ts">
import Sound from './Sound.vue';
import { useHomeRoute } from '@/shared/composables/useHomeRoute';
import FancyButton from '@/ui/components/FancyButton.vue';
import { useRoute, type RouterLinkProps } from 'vue-router';

const homeRoute = useHomeRoute();

const { to } = defineProps<{
  to?: RouterLinkProps['to'];
}>();
const route = useRoute();
</script>

<template>
  <div class="back-button">
    <Sound sound="whoosh" :triggers="['mousedown']">
      <Sound
        sound="card-hover"
        :triggers="['mouseenter']"
        :volume="0.4"
        :hoverDelay="150"
      >
        <FancyButton
          text="Back"
          size="md"
          :to="
            route.query.from
              ? { name: route.query.from as any }
              : (to ?? homeRoute)
          "
        />
      </Sound>
    </Sound>
  </div>
</template>

<style scoped lang="postcss"></style>
