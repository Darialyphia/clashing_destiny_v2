<script setup lang="ts">
import MissionRoad from '@/client-v2/components/MissionRoad.vue';
import { missions } from '@/pages/missions';
import {
  getMissionTitle,
  getOnboardingProgress
} from '@/tutorial/onboarding/onboardingProgress';
import { useOnboardingProgress } from '@/tutorial/onboarding/useOnboarding';

definePage({
  name: 'ClientV2Learn'
});

const { progress: savedProgress, error } = useOnboardingProgress();
// without the player's progress, every mission can still be played
const progress = computed(() => {
  if (!error.value) return savedProgress.value;
  const ids = missions.map(({ id }) => id);
  return getOnboardingProgress(missions, ids);
});
const next = computed(() => progress.value?.nextMission);
</script>

<template>
  <main class="learn">
    <template v-if="progress">
      <MissionRoad :missions="progress.missions" />

      <div class="brief" data-in="left">
        <h1>{{ next ? getMissionTitle(next) : 'Missions' }}</h1>
        <p>
          {{
            next?.tagline ??
            'Fight the battles against Kaleos again, or look up a rule.'
          }}
        </p>
        <div class="actions">
          <RouterLink
            v-if="next"
            :to="{ name: 'TutorialMission', params: { id: next.id } }"
            class="start px-cut"
          >
            Start mission
          </RouterLink>
          <RouterLink
            :to="{ name: 'ClientV2Rules' }"
            :class="next ? 'link' : 'start px-cut'"
          >
            Read the rules
          </RouterLink>
        </div>
      </div>
    </template>
  </main>
</template>

<style scoped lang="postcss">
.brief {
  position: absolute;
  left: 3rem;
  bottom: 3rem;
  max-width: 40rem;
  h1 {
    font-size: 3.4rem;
    margin-bottom: 0.7rem;
  }
  p {
    font-size: 1.25rem;
    color: var(--soft);
  }
}
.actions {
  display: flex;
  align-items: center;
  gap: 1.75rem;
  margin-top: 1.4rem;
  a {
    font-size: 1.2rem;
    font-weight: 700;
  }
}
.start {
  padding: 1rem 2rem;
  background: linear-gradient(var(--gold), #c9955a);
  text-decoration: none;
  transition: scale 0.4s var(--spring);
  .actions & {
    color: var(--ink);
  }
  &:hover {
    scale: 1.06;
  }
  &:active {
    scale: 0.96;
  }
}

.is-compact .brief {
  max-width: 34rem;
  h1 {
    font-size: 2.4rem;
  }
}
</style>
