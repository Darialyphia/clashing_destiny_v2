<script setup lang="ts">
import { useAuthedQuery } from '@/auth/composables/useAuth';
import { api } from '@game/api';
import SelectableSounds from '@/shared/components/SelectableSounds.vue';

const { data: unopenedPacks } = useAuthedQuery(api.cards.unopenedPacks, {});

const boosterPackButtonLabel = computed(() => {
  return unopenedPacks.value?.packs.length > 1
    ? `${unopenedPacks.value.packs.length} packs available`
    : `${unopenedPacks.value.packs.length} pack available`;
});
</script>

<template>
  <Transition name="boosters">
    <div v-if="unopenedPacks?.packs.length > 0" class="boosters">
      <SelectableSounds>
        <RouterLink :to="{ name: 'Boosters' }" aria-label="boosters">
          <span
            class="dual-text"
            :data-text="boosterPackButtonLabel"
            :style="{
              '--dual-text-stroke': '6px',
              '--dual-text-stroke-offset-y': '-4px',
              '--top-color': 'var(--orange-3)',
              '--bottom-color': 'var(--blue-3)',
              '--gradient-threshold': '60%'
            }"
          >
            {{ boosterPackButtonLabel }}
          </span>
        </RouterLink>
      </SelectableSounds>
    </div>
  </Transition>
</template>

<style scoped lang="postcss">
.boosters {
  display: block;
  /* width: 314px; */
  height: 219px;
  background-image: url('@/assets/ui/card/v3/boosters.png');
  background-size: cover;
  position: absolute;
  bottom: var(--size-12);
  left: var(--size-13);
  display: grid;
  place-content: center;
  font-size: var(--font-size-6);
  font-weight: var(--font-weight-7);
  z-index: 0;
  transition:
    filter 0.3s var(--ease-3),
    scale 0.3s var(--ease-elastic-3);
  padding-bottom: var(--size-5);
  &:hover {
    scale: 1.1;
    filter: brightness(1.3) drop-shadow(0 0 5px var(--yellow-3));
  }

  &.boosters-enter-active,
  &.boosters-leave-active {
    transition:
      opacity 0.3s var(--ease-2),
      scale 0.3s var(--ease-elastic-3);
  }
  &.boosters-enter-from,
  &.boosters-leave-to {
    opacity: 0;
    scale: 0;
  }
}
</style>
