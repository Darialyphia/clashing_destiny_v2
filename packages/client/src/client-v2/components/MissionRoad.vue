<script setup lang="ts">
import type { TutorialMission } from '@/pages/missions';
import {
  getMissionTitle,
  type OnboardingProgress
} from '@/tutorial/onboarding/onboardingProgress';
import { useToast } from '@/ui/composables/useToast';

defineProps<{ missions: OnboardingProgress<TutorialMission>['missions'] }>();

const { add: addToast } = useToast();
</script>

<template>
  <ol
    class="road"
    aria-label="Missions"
    :style="{ '--count': missions.length }"
  >
    <li
      v-for="(mission, index) in missions"
      :key="mission.id"
      data-in
      :class="`is-${mission.status}`"
      :style="{ '--i': index }"
    >
      <component
        :is="mission.status === 'locked' ? 'button' : 'RouterLink'"
        :to="
          mission.status === 'locked'
            ? undefined
            : { name: 'TutorialMission', params: { id: mission.id } }
        "
        class="stop"
        @click="
          mission.status === 'locked' &&
          addToast({ title: 'Win the mission before it first' })
        "
      >
        <span
          class="art"
          :style="{ '--column': index % 3, '--row': Math.floor(index / 3) }"
        />
        <span class="number">{{ index + 1 }}</span>
        <strong>{{ getMissionTitle(mission) }}</strong>
        <small v-if="mission.status === 'completed'">Play again</small>
        <small v-else-if="mission.status === 'locked'">Locked</small>
        <small v-else>Next up</small>
      </component>
    </li>
  </ol>
</template>

<style scoped lang="postcss">
.road {
  position: absolute;
  inset: var(--road-top, 12rem) 3rem auto;
  display: grid;
  /* always on one line: a long title is never next to another one, the road goes up and down */
  grid-template-columns: repeat(var(--count), minmax(0, 1fr));
  padding: 0;
  list-style: none;
}
li {
  position: relative;
  /* the road to the next mission */
  &:not(:last-child)::after {
    content: '';
    position: absolute;
    top: 9.8rem;
    left: 50%;
    width: 100%;
    height: 0.4rem;
    z-index: -1;
    background: repeating-linear-gradient(
      90deg,
      var(--line) 0 0.8rem,
      #0000 0.8rem 1.6rem
    );
  }
  &.is-completed::after {
    background: linear-gradient(90deg, var(--gold), var(--cyan));
  }
  /* a road that goes up and down */
  &:nth-child(even) {
    top: 3.5rem;
    &::after {
      rotate: -11deg;
    }
  }
  &:nth-child(odd)::after {
    rotate: 11deg;
    translate: 0 1.6rem;
  }
}
.stop {
  width: 100%;
  display: grid;
  justify-items: center;
  color: inherit;
  text-align: center;
  text-decoration: none;
  transition: translate 0.5s var(--spring);
  &:hover {
    translate: 0 -0.8rem;
  }
  strong {
    white-space: nowrap;
    font: 700 1.9rem/1.1 var(--display);
    text-shadow: 0 0.12rem 0.5rem var(--ink);
  }
  small {
    font-size: 1.05rem;
    color: var(--mute);
  }
}
.art {
  height: 18rem;
  aspect-ratio: 3 / 4;
  border: 0.45rem solid #0000;
  border-radius: 50%;
  /* the pictures of the missions are in one image, in order: 3 columns and 2 rows.
     They are a bit taller than the oval, which shows their middle.
     Under them, the golden frame shows through the border */
  background:
    url('@/assets/ui/tutorial-locations/tutorial-locations.webp')
      calc(var(--column) * 50%) calc(5% + var(--row) * 90%) / 300% auto
      padding-box,
    linear-gradient(
        160deg,
        var(--bone),
        var(--gold) 35%,
        var(--bronze) 65%,
        var(--gold)
      )
      border-box;
  /* painted, unlike the pixel art of the rest of the game */
  image-rendering: auto;
  box-shadow:
    0 0 0 0.15rem var(--ink),
    0 0.6rem 1.4rem rgb(0 0 0 / 0.5);
  transition: filter 0.3s;
  .is-locked & {
    filter: brightness(0.35) saturate(0.4);
  }
  .is-next & {
    filter: drop-shadow(0 0 1.4rem var(--cyan));
    animation: hover-in-air 3.4s ease-in-out infinite;
  }
}
@keyframes hover-in-air {
  50% {
    translate: 0 -0.7rem;
  }
}
.number {
  /* above the picture, whose filters would cover it */
  position: relative;
  display: grid;
  place-items: center;
  width: 2.8rem;
  aspect-ratio: 1;
  margin: -1.6rem 0 0.8rem;
  font: 800 1.6rem/1 var(--display);
  color: var(--ink);
  background: var(--gold);
  .is-next & {
    background: var(--cyan);
  }
  .is-locked & {
    background: var(--line);
  }
}
.is-next small {
  color: var(--cyan);
}

.is-compact {
  .road {
    top: var(--road-top, 7.5rem);
  }
  li:not(:last-child)::after {
    top: 7.5rem;
  }
  .art {
    height: 13.5rem;
  }
}
</style>
