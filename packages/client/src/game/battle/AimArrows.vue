<script setup lang="ts">
import AimArrow from './AimArrow.vue';
import { useBattleStage } from './useBattleStage';
import { useStageBoxes } from './useDrag';
import { SPOTLIGHT, useSpotlight } from './useSpotlight';
import { useTargeting } from './useTargeting';
import { useUnitOrders } from './useUnitOrders';

/** The arrows of what is being done: a unit that is dragged, a card that asks for targets, or what the opponent does. */
const orders = useUnitOrders();
const { current: request, picked, isPointing, ...targeting } = useTargeting();

const sourcePlace = () =>
  request.value && targeting.placeOf(request.value.sourceId);

const { element: stage } = useBattleStage();
const { boxOf } = useStageBoxes();
const { arrows } = useSpotlight();
const shownSource = () => {
  if (arrows.value?.from !== SPOTLIGHT) {
    return arrows.value && targeting.placeOf(arrows.value.from);
  }
  const card = stage.value?.querySelector('[data-spotlight]');
  return card ? boxOf(card).center : null;
};
</script>

<template>
  <AimArrow
    v-if="orders.held.value"
    :from="() => orders.held.value?.from ?? null"
    :to="orders.pointerAt"
    :color="orders.aimedOrder.value ?? 'move'"
  />
  <AimArrow
    v-for="id in arrows?.to"
    :key="id"
    :from="shownSource"
    :to="() => targeting.placeOf(id)"
    :color="arrows!.color"
  />
  <template v-if="request">
    <AimArrow
      v-for="id in picked"
      :key="id"
      :from="sourcePlace"
      :to="() => targeting.placeOf(id)"
      color="pick"
    />
    <AimArrow
      v-if="isPointing"
      :from="sourcePlace"
      :to="targeting.pointerAt"
      color="pick"
    />
  </template>
</template>
