<script setup lang="ts">
import { onKeyStroke } from '@vueuse/core';
import type { ContestSubmission } from '@game/api';
import BlueprintCard from '@/card/components/BlueprintCard.vue';
import { useStage } from '@/client-v2/composables/useStage';
import { designBlueprint } from '@/contest/card-design';
import { useContestVotes } from '@/contest/composables/useContest';
import VoteButton from './VoteButton.vue';

/** A card of the contest up close. */
const { submission } = defineProps<{ submission: ContestSubmission }>();
const emit = defineEmits<{ close: [] }>();

const { scale, isCompact } = useStage();
const { isOpen } = useContestVotes();
const blueprint = computed(() =>
  designBlueprint(submission.id, submission.card)
);

const closeButton = useTemplateRef('closeButton');
onMounted(() => closeButton.value?.focus({ preventScroll: true }));
onKeyStroke('Escape', () => emit('close'));
</script>

<template>
  <div
    class="inspector"
    role="dialog"
    aria-modal="true"
    :aria-label="submission.card.name"
    @click.self="emit('close')"
  >
    <div class="card" :style="{ '--pixel-scale': (isCompact ? 3 : 4) * scale }">
      <BlueprintCard :blueprint="blueprint" :is-tilt-enabled="false" />
    </div>
    <div class="details">
      <h2>{{ submission.card.name }}</h2>
      <p>
        by
        <RouterLink
          class="link"
          :to="{
            name: 'ClientV2Profile',
            params: { slug: submission.author.slug }
          }"
        >
          {{ submission.author.username }}
        </RouterLink>
      </p>
      <div class="actions">
        <VoteButton v-if="isOpen" :submission-id="submission.id" />
        <button ref="closeButton" class="btn px-cut" @click="emit('close')">
          Close
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped lang="postcss">
.inspector {
  position: absolute;
  inset: 0;
  z-index: 40;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 4rem;
  padding-top: 5rem;
  background: radial-gradient(
    rgb(from var(--raised) r g b / 0.9),
    rgb(from var(--ink) r g b / 0.97) 75%
  );
}
.card {
  animation: pull-out 0.7s var(--spring);
}
@keyframes pull-out {
  from {
    transform: translateY(8rem) rotate(-9deg) scale(0.4);
  }
}
.details {
  width: 26rem;
}
h2 {
  font-size: 3.4rem;
  overflow-wrap: anywhere;
}
p {
  margin-top: 0.6rem;
  font-size: 1.4rem;
}
.actions {
  display: flex;
  align-items: center;
  gap: 1rem;
  margin-top: 2rem;
  font-size: 1.4rem;
}
</style>
