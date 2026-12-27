<script setup lang="ts">
import BattleCard from './BattleCard.vue';
import { usePlaySound } from '@/shared/composables/useSoundEffect';
import MetalButton from './MetalButton.vue';
import { useBattleStage } from './useBattleStage';
import { useChoices, type QuestionRequest } from './useChoices';

/** The card that asks, and its answers next to it. */
const { request } = defineProps<{ request: QuestionRequest }>();
const { unit, isPhone } = useBattleStage();
const { answer } = useChoices();
const playSound = usePlaySound();
const scale = computed(() => (isPhone.value ? 1.7 : 2.3));

const choose = (id: string) => {
  playSound('select');
  answer('question', id);
};
</script>

<template>
  <div class="question">
    <BattleCard
      :face="request.source"
      :style="{ '--pixel-scale': scale * unit }"
    />
    <ul>
      <li v-for="{ id, label } in request.answers" :key="id">
        <MetalButton :label="label" @click="choose(id)" />
      </li>
    </ul>
  </div>
</template>

<style scoped lang="postcss">
.question {
  position: absolute;
  left: 50%;
  top: calc(var(--u) * 550);
  translate: -50% -50%;
  display: flex;
  align-items: center;
  gap: calc(var(--u) * 70);
  filter: drop-shadow(0 0 calc(var(--u) * 14) #0d0a11);
  .is-phone & {
    top: calc(var(--u) * 217);
    gap: calc(var(--u) * 34);
  }
}
ul {
  display: grid;
  gap: calc(var(--u) * 26);
  --w: 380;
  --h: 88;
  .is-phone & {
    gap: calc(var(--u) * 14);
    --w: 210;
    --h: 56;
    --text: 23;
  }
}
/* a long answer goes on several lines */
.metal {
  width: 100%;
  max-width: calc(var(--u) * var(--w));
}
</style>
