<script setup lang="ts">
import { Icon } from '@iconify/vue';
import FancyButton from '@/ui/components/FancyButton.vue';
import CardSpriteThumb from '@/matchmaking/components/CardSpriteThumb.vue';
import { CARDS_DICTIONARY } from '@game/engine/src/card/sets';
import { SPEAKERS } from '@/pages/missions/speakers';
import { assets } from '@/assets';
import type { OnboardingProgress } from './onboardingProgress';
import type { TutorialMission } from '@/pages/missions';

const { progress, isSkipping = false } = defineProps<{
  progress: OnboardingProgress<TutorialMission>;
  isSkipping?: boolean;
}>();

const emit = defineEmits<{ skip: [] }>();

const isConfirmingSkip = ref(false);

const lieutenant = CARDS_DICTIONARY[SPEAKERS.lieutenant.portrait];

const nextMissionIndex = computed(() =>
  progress.missions.findIndex(m => m.status === 'next')
);

// mission names read "Mission 1: The Outpost", the overlay shows the number apart
const toTitle = (name: string) => name.replace(/^Mission \d+:\s*/, '');

const lieutenantLine = computed(() =>
  progress.completedCount
    ? 'Well fought, Commander. Kaleos is not done with us yet.'
    : 'Commander! Kaleos Xaan marches on our lands. We await your orders.'
);
</script>

<template>
  <div v-if="progress.nextMission" class="panel">
    <div class="speaker">
      <CardSpriteThumb class="portrait" :blueprint="lieutenant" :size="96" />
      <div class="bubble">
        <span class="speaker-name">{{ SPEAKERS.lieutenant.name }}</span>
        <p>{{ lieutenantLine }}</p>
      </div>
    </div>

    <section
      :key="progress.nextMission.id"
      class="mission-card"
      :style="{
        '--bg': assets['backgrounds/battle-background-hirez-pixel'].css
      }"
    >
      <p class="eyebrow">
        Mission {{ (nextMissionIndex ?? 0) + 1 }} of
        {{ progress.missions.length }}
      </p>
      <h2
        id="onboarding-mission-title"
        class="dual-text mission-title"
        :data-text="toTitle(progress.nextMission.name)"
      >
        {{ toTitle(progress.nextMission.name) }}
      </h2>
      <p class="tagline">{{ progress.nextMission.tagline }}</p>

      <FancyButton
        text="Play"
        size="lg"
        class="play-button"
        :to="{
          name: 'TutorialMission',
          params: { id: progress.nextMission.id }
        }"
      />
    </section>

    <ol
      class="track"
      aria-label="Mission progress"
      :style="{ '--count': progress.missions.length }"
    >
      <li
        v-for="(mission, index) in progress.missions"
        :key="mission.id"
        :class="`is-${mission.status}`"
      >
        <span class="node" aria-hidden="true">
          <Icon v-if="mission.status === 'completed'" icon="mdi:check" />
          <Icon
            v-else-if="mission.status === 'locked'"
            icon="material-symbols:lock"
          />
          <template v-else>{{ index + 1 }}</template>
        </span>
        <span v-if="mission.status === 'locked'" class="label">
          <span class="sr-only">Mission {{ index + 1 }}, locked</span>
        </span>
        <span v-else class="label">
          {{ toTitle(mission.name) }}
          <span v-if="mission.status === 'completed'" class="sr-only">
            (done)
          </span>
        </span>
      </li>
    </ol>

    <footer class="skip">
      <div v-if="isConfirmingSkip" class="skip-confirm" role="alertdialog">
        <p>
          Skip the tutorial? You can still play the missions from
          <strong>Learn to Play</strong>
          .
        </p>
        <div class="skip-actions">
          <FancyButton
            text="Skip tutorial"
            variant="error"
            size="sm"
            :is-loading="isSkipping"
            @click="emit('skip')"
          />
          <FancyButton
            text="Cancel"
            size="sm"
            :disabled="isSkipping"
            @click="isConfirmingSkip = false"
          />
        </div>
      </div>
      <button v-else class="skip-link" @click="isConfirmingSkip = true">
        Skip tutorial
      </button>
    </footer>
  </div>
</template>

<style scoped lang="postcss">
.panel {
  width: min(var(--size-lg), 100%);
  display: flex;
  flex-direction: column;
  gap: var(--size-5);
  animation: rise 0.6s var(--ease-out-3) both;
}

@keyframes rise {
  from {
    opacity: 0;
    translate: 0 var(--size-6);
  }
}

/* the Lieutenant, introducing the mission */
.speaker {
  display: flex;
  align-items: flex-end;
  gap: var(--size-3);
}

.portrait {
  flex-shrink: 0;
  border: solid 2px #d7ad42;
  border-radius: var(--radius-2);
  background: hsl(0 0% 0% / 0.6);
  box-shadow: 0 0 var(--size-4) hsl(45 65% 55% / 0.35);
}

.bubble {
  position: relative;
  padding: var(--size-3) var(--size-4);
  background: var(--surface-1);
  border: solid 2px #d7ad42;
  border-radius: var(--radius-3);
  font-size: var(--font-size-2);
  line-height: var(--line-height-3);
  animation: rise 0.5s 0.3s var(--ease-out-3) both;

  &::before {
    content: '';
    position: absolute;
    left: calc(-1 * var(--size-2));
    bottom: var(--size-4);
    width: var(--size-3);
    aspect-ratio: 1;
    rotate: 45deg;
    background: var(--surface-1);
    border-left: solid 2px #d7ad42;
    border-bottom: solid 2px #d7ad42;
  }
}

.speaker-name {
  display: block;
  font-weight: var(--font-weight-7);
  color: var(--primary);
}

/* the next mission */
.mission-card {
  position: relative;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  gap: var(--size-3);
  padding: var(--size-8) var(--size-7) var(--size-7);
  border: solid 2px #d7ad42;
  border-radius: var(--radius-3);
  outline: solid 4px hsl(0 0% 0% / 0.8);
  background:
    linear-gradient(
      to bottom,
      hsl(0 0% 0% / 0.55),
      hsl(0 0% 0% / 0.65) 45%,
      hsl(0 0% 0% / 0.9)
    ),
    var(--bg) center / cover;
  box-shadow:
    var(--shadow-5),
    0 0 var(--size-10) hsl(45 65% 55% / 0.2);
}

.eyebrow {
  font-size: var(--font-size-1);
  font-weight: var(--font-weight-7);
  letter-spacing: 0.25em;
  text-transform: uppercase;
  color: #d7ad42;
  text-shadow:
    0 0 4px black,
    0 2px 4px black;
}

.mission-title {
  font-family: 'Cinzel Decorative', serif;
  font-size: var(--font-size-7);
  font-weight: var(--font-weight-7);
  line-height: 1.2;
  --dual-text-stroke: 3px;

  @screen lt-lg {
    font-size: var(--font-size-6);
  }
}

.tagline {
  max-width: 40ch;
  font-size: var(--font-size-3);
  line-height: var(--line-height-3);
  color: var(--text-1);
  text-wrap: balance;
  text-shadow: 0 2px 4px black;
}

.play-button {
  margin-block-start: var(--size-4);
  min-width: var(--size-14);
  animation: glow 2.5s var(--ease-in-out-2) infinite;
}

@keyframes glow {
  50% {
    filter: brightness(1.2) drop-shadow(0 0 var(--size-3) hsl(45 80% 55% / 0.6));
  }
}

/* progress through the missions, the locked ones stay hidden */
.track {
  list-style: none;
  padding: 0;
  display: grid;
  grid-template-columns: repeat(var(--count, 5), 1fr);

  li {
    position: relative;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: var(--size-2);
    text-align: center;

    /* the line to the previous mission */
    &:not(:first-child)::before {
      content: '';
      position: absolute;
      top: calc(var(--node-size) / 2 - 1px);
      right: 50%;
      width: 100%;
      height: 2px;
      background: hsl(0 0% 100% / 0.15);
      z-index: -1;
    }

    &.is-completed + li::before {
      background: #d7ad42;
    }
  }

  --node-size: 2.25rem;
}

.node {
  display: grid;
  place-items: center;
  width: var(--node-size);
  aspect-ratio: 1;
  border-radius: var(--radius-round);
  font-weight: var(--font-weight-8);
  border: solid 2px hsl(0 0% 100% / 0.2);
  background: var(--surface-1);
  color: var(--text-2);

  .is-completed & {
    border-color: #d7ad42;
    background: #d7ad42;
    color: black;
  }

  .is-next & {
    border-color: #efef9f;
    color: #efef9f;
    animation: pulse 2s ease-out infinite;
  }

  .is-locked & {
    opacity: 0.5;
  }
}

@keyframes pulse {
  from {
    box-shadow: 0 0 0 0 hsl(45 80% 60% / 0.7);
  }
  to {
    box-shadow: 0 0 0 var(--size-3) hsl(45 80% 60% / 0);
  }
}

.label {
  font-size: var(--font-size-0);
  color: var(--text-2);
  line-height: var(--line-height-2);

  .is-next & {
    color: #efef9f;
    font-weight: var(--font-weight-6);
  }
}

/* skipping the whole tutorial, kept discreet */
.skip {
  display: flex;
  justify-content: center;
  min-height: var(--size-8);
}

.skip-link {
  font-size: var(--font-size-1);
  color: var(--text-2);
  text-decoration: underline;
  text-underline-offset: 3px;
  opacity: 0.7;
  transition: opacity 0.2s;

  &:hover,
  &:focus-visible {
    opacity: 1;
  }
}

.skip-confirm {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: var(--size-3) var(--size-4);
  padding: var(--size-3) var(--size-4);
  border: solid 1px hsl(0 0% 100% / 0.15);
  border-radius: var(--radius-2);
  background: hsl(0 0% 0% / 0.6);
  font-size: var(--font-size-1);
  animation: rise 0.25s var(--ease-out-3) both;
}

.skip-actions {
  display: flex;
  gap: var(--size-2);
}

@media (prefers-reduced-motion: reduce) {
  .panel,
  .bubble,
  .play-button,
  .node,
  .skip-confirm {
    animation: none !important;
  }
}
</style>
