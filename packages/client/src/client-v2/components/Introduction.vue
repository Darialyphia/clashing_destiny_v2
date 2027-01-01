<script setup lang="ts">
import type { TutorialMission } from '@/pages/missions';
import { SPEAKERS } from '@/pages/missions/speakers';
import {
  getMissionTitle,
  type OnboardingProgress
} from '@/tutorial/onboarding/onboardingProgress';
import { useSkipTutorial } from '@/tutorial/onboarding/useOnboarding';
import { useToast } from '@/ui/composables/useToast';
import MissionRoad from './MissionRoad.vue';
import PixelSprite from './PixelSprite.vue';

/** What new players see instead of the menus, until they have won or skipped the missions. */
const { progress } = defineProps<{
  progress: OnboardingProgress<TutorialMission>;
}>();

const next = computed(() => progress.nextMission);

const { skipTutorial, isLoading: isSkipping } = useSkipTutorial();
const { add: addToast } = useToast();
const isConfirming = ref(false);
// once it is recorded, the progress updates and the menus replace this screen
const skip = async () => {
  if (await skipTutorial()) return;
  addToast({
    title: 'The introduction couldn’t be skipped',
    description: 'Your progress wasn’t saved. Try again in a moment.',
    variant: 'error'
  });
};
</script>

<template>
  <main class="introduction">
    <MissionRoad :missions="progress.missions" />

    <div class="lieutenant" data-in="left" style="--i: 6">
      <span class="figure">
        <PixelSprite :id="SPEAKERS.lieutenant.portrait" :size="5" />
      </span>
      <p class="speech">
        <i class="px-frame px-cut" />
        <strong>{{ SPEAKERS.lieutenant.name }}</strong>
        {{
          progress.completedCount
            ? 'Well fought, Commander. Kaleos is not done with us yet.'
            : 'Commander! Kaleos Xaan marches on our lands. We await your orders.'
        }}
      </p>
    </div>

    <section v-if="next" class="brief" data-in="right" style="--i: 8">
      <small>
        Mission {{ progress.completedCount + 1 }} of
        {{ progress.missions.length }}
      </small>
      <h1>{{ getMissionTitle(next) }}</h1>
      <p>{{ next.tagline }}</p>
      <RouterLink
        class="play play-face px-cut"
        :to="{ name: 'TutorialMission', params: { id: next.id } }"
      >
        Play
      </RouterLink>
    </section>

    <div class="skip">
      <button v-if="!isConfirming" class="link" @click="isConfirming = true">
        Skip the introduction
      </button>
      <div v-else class="confirm" role="alertdialog" aria-label="Skip">
        <i class="px-frame px-cut" />
        <p>You can still play the missions later, from Learn.</p>
        <button
          class="btn is-danger px-cut"
          :disabled="isSkipping"
          @click="skip"
        >
          Skip
        </button>
        <button
          class="btn px-cut"
          :disabled="isSkipping"
          @click="isConfirming = false"
        >
          Cancel
        </button>
      </div>
    </div>
  </main>
</template>

<style scoped lang="postcss">
.introduction {
  --road-top: 7.5rem;
}

.lieutenant {
  position: absolute;
  left: 3rem;
  bottom: 3.5rem;
  display: flex;
  align-items: center;
}
.figure {
  position: relative;
  width: 21rem;
  height: 17rem;
  > * {
    left: 50%;
    bottom: 1rem;
  }
}
.speech {
  position: relative;
  isolation: isolate;
  max-width: 28rem;
  padding: 1.4rem 1.8rem 1.6rem;
  font-size: 1.35rem;
  strong {
    display: block;
    font: 700 1.6rem/1.3 var(--display);
    color: var(--gold);
  }
  /* points at who is speaking */
  &::before {
    content: '';
    position: absolute;
    right: 100%;
    top: 50%;
    width: 1rem;
    height: 1.5rem;
    translate: 0.1rem -50%;
    background: var(--gold);
    clip-path: polygon(
      100% 0,
      100% 100%,
      66% 100%,
      66% 83%,
      33% 83%,
      33% 66%,
      0 66%,
      0 34%,
      33% 34%,
      33% 17%,
      66% 17%,
      66% 0
    );
  }
}

/* Play is where it always is: see PlayDock.vue */
.brief {
  position: absolute;
  right: 3rem;
  bottom: 2.75rem;
  width: 27rem;
  text-align: center;
  text-shadow: 0 0.12rem 0.5rem var(--ink);
  small {
    font-size: 1.15rem;
    font-weight: 700;
    color: var(--gold);
  }
  h1 {
    margin: 0.3rem 0 0.7rem;
    font-size: 3.2rem;
  }
  p {
    font-size: 1.25rem;
    color: var(--soft);
    text-wrap: balance;
  }
}
.play {
  display: grid;
  place-items: center;
  height: 6.9rem;
  margin-top: 1.4rem;
  font: 800 4rem/1 var(--display);
  transition: scale 0.6s var(--spring);
  &:hover {
    scale: 1.045;
  }
  &:active {
    scale: 0.96;
  }
}

.skip {
  position: absolute;
  top: 2rem;
  right: max(3rem, var(--window-controls-right) + 1rem);
  font-size: 1.15rem;
  .link {
    padding: 0.6rem 0;
  }
}
.confirm {
  position: relative;
  isolation: isolate;
  display: flex;
  align-items: center;
  gap: 0.8rem;
  padding: 1rem 1.2rem 1rem 1.6rem;
  p {
    margin-right: 0.8rem;
    font-size: inherit;
  }
}

.is-compact {
  .introduction {
    --road-top: 4.5rem;
  }
  .lieutenant {
    left: 0;
    bottom: 1.5rem;
  }
  .figure {
    width: 17rem;
    height: 14rem;
  }
  .brief {
    bottom: 1.5rem;
    h1 {
      font-size: 2.6rem;
    }
  }
  .play {
    height: 5.6rem;
    margin-top: 0.9rem;
  }
  .skip {
    top: 1rem;
    font-size: 1.4rem;
  }
}
</style>
