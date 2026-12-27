<script setup lang="ts">
import type { Battle } from './battle';
import TurnButton from './TurnButton.vue';
import { useHiddenParts } from './useHiddenParts';
import VictoryPoints from './VictoryPoints.vue';

/** How close each player is to winning, on their side of the button that ends the action. */
const { battle } = defineProps<{ battle: Battle }>();
defineSlots<{
  /** instead of the button */
  turn?: () => any;
}>();
const hidden = useHiddenParts();
</script>

<template>
  <div class="turn-column" :class="{ 'is-wide': $slots.turn }">
    <VictoryPoints
      :id="`victory-points-${battle.players.theirs.id}`"
      class="part"
      :class="{ 'is-hidden': hidden.has('victoryPoints') }"
      side="theirs"
      :points="battle.players.theirs.victoryPoints"
      :total="battle.pointsToWin"
    />
    <slot name="turn">
      <TurnButton
        class="part"
        :class="{ 'is-hidden': hidden.has('turnButton') }"
        :is-my-move="battle.hasInitiative"
        :has-opponent-passed="battle.passed === 'theirs'"
      />
    </slot>
    <VictoryPoints
      :id="`victory-points-${battle.players.mine.id}`"
      class="part"
      :class="{ 'is-hidden': hidden.has('victoryPoints') }"
      side="mine"
      :points="battle.players.mine.victoryPoints"
      :total="battle.pointsToWin"
    />
  </div>
</template>

<style scoped lang="postcss">
.turn-column {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
}
</style>
