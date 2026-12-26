<script setup lang="ts">
import { assets } from '@/assets';
import { CURRENT_MISSION, MISSIONS } from './prototypeData';
import { usePrototype } from './usePrototype';

const { toast } = usePrototype();

const steps = MISSIONS.map((mission, index) => ({
  ...mission,
  state:
    index < CURRENT_MISSION
      ? 'won'
      : index === CURRENT_MISSION
        ? 'current'
        : 'locked',
  art: assets[`cards/locations/${mission.location}`].path
}));
const current = steps[CURRENT_MISSION];
</script>

<template>
  <main class="learn">
    <ol>
      <li
        v-for="(mission, index) in steps"
        :key="mission.id"
        data-in
        :class="`is-${mission.state}`"
        :style="{ '--i': index }"
      >
        <component
          :is="mission.state === 'locked' ? 'button' : 'RouterLink'"
          :to="
            mission.state === 'locked' ? undefined : `/missions/${mission.id}`
          "
          class="stop"
          @click="
            mission.state === 'locked' &&
            toast('Win the mission before it first')
          "
        >
          <img class="art" :src="mission.art" alt="" />
          <span class="number">{{ index + 1 }}</span>
          <strong>{{ mission.name }}</strong>
          <small v-if="mission.state === 'won'">Won, play again</small>
          <small v-else-if="mission.state === 'locked'">Locked</small>
          <small v-else>Next up</small>
        </component>
      </li>
    </ol>
    <div class="brief" data-in="left">
      <h1>{{ current.name }}</h1>
      <p>{{ current.tagline }}</p>
      <div class="actions">
        <RouterLink :to="`/missions/${current.id}`" class="start px-cut">
          Start mission
        </RouterLink>
        <RouterLink to="/rules" class="rules">Read the rules</RouterLink>
      </div>
    </div>
  </main>
</template>

<style scoped lang="postcss">
ol {
  position: absolute;
  inset: 12rem 5rem auto;
  display: grid;
  grid-template-columns: repeat(5, 1fr);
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
  &.is-won::after {
    background: linear-gradient(90deg, var(--gold), var(--cyan));
  }
  /* a road that goes up and down */
  &:nth-child(even) {
    top: 3.5rem;
    &::after {
      rotate: -10deg;
    }
  }
  &:nth-child(odd)::after {
    rotate: 10deg;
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
  image-rendering: pixelated;
  transition: filter 0.3s;
  .is-locked & {
    filter: brightness(0.35) saturate(0.4);
  }
  .is-current & {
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
  display: grid;
  place-items: center;
  width: 2.8rem;
  aspect-ratio: 1;
  margin: -1.6rem 0 0.8rem;
  font: 800 1.6rem/1 var(--display);
  color: var(--ink);
  background: var(--gold);
  .is-current & {
    background: var(--cyan);
  }
  .is-locked & {
    background: var(--line);
  }
}
.is-current small {
  color: var(--cyan);
}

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
    color: inherit;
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
.rules {
  text-decoration: underline;
  text-underline-offset: 0.3em;
}

.is-compact {
  ol {
    top: 7.5rem;
  }
  li:not(:last-child)::after {
    top: 7.5rem;
  }
  .art {
    height: 13.5rem;
  }
  .brief {
    max-width: 24rem;
    :is(h1, p) {
      display: none;
    }
  }
}
</style>
