<script setup lang="ts">
import UiSimpleTooltip from '@/ui/components/UiSimpleTooltip.vue';
import { uppercaseFirstLetter } from '@game/shared';

const { locations } = defineProps<{
  locations: string;
}>();

// const ctx = useRichTextContext();

// const locationsArray = computed(() => {
//   return locations.split(',').map(r => r.trim()) as Array<
//     CardLocation | 'battlefield'
//   >;
// });
const isDisabled = computed(() => {
  return false;
  // if (!ctx?.card?.value) return false;
  // if (alwaysActive) return false;
  // return !locationsArray.value.some(loc => {
  //   if (loc === 'battlefield') {
  //     return (
  //       ctx.card.value?.location === CARD_LOCATIONS.LEFT_BATTLEFIELD ||
  //       ctx.card.value?.location === CARD_LOCATIONS.RIGHT_BATTLEFIELD
  //     );
  //   }
  //   return ctx.card.value?.location === loc;
  // });
});
</script>

<template>
  <span class="job-bonus" :class="{ disabled: isDisabled }">
    <UiSimpleTooltip>
      <template #trigger>
        <!--prettier-ignore-->
        <span class="badge">In&nbsp;{{ locations.toLocaleLowerCase().replaceAll(/,/g, ', ') }}</span>
      </template>

      Activates if this card is in your
      {{
        uppercaseFirstLetter(
          locations.toLocaleLowerCase().replaceAll(/,/g, ', ')
        )
      }}.
    </UiSimpleTooltip>
    <slot />
  </span>
</template>

<style scoped lang="postcss">
.badge {
  background: linear-gradient(
    to bottom,
    hsl(var(--yellow-5-hsl) / 0.6) 50%,
    hsl(var(--yellow-7-hsl) / 0.6) 50%
  );
  border: solid calc(0.5px * var(--pixel-scale)) hsl(var(--yellow-9-hsl) / 0.6);
  color: white;
  font-size: 0.9em;
  padding-inline: calc(4px * var(--pixel-scale));
  border-radius: var(--radius-pill);
  font-family: var(--font-system-ui);
  font-weight: var(--font-weight-5);
  -webkit-text-stroke: calc(1.5px * var(--pixel-scale)) black;
  paint-order: stroke fill;
  padding-bottom: calc(1px * var(--pixel-scale));
  margin-right: 1ch;
}

.disabled {
  > .badge {
    opacity: 0.5;
    background: var(--gray-4);
    border-color: var(--gray-6);
  }
}
</style>
