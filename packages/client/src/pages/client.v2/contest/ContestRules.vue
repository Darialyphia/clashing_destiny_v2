<script setup lang="ts">
import {
  CONTEST_REWARDED_PLACES,
  CONTEST_STATES,
  CONTEST_VOTES_PER_PLAYER,
  type ContestState
} from '@game/api';
import { useMyContestEntry } from '@/contest/composables/useContest';

/** How the contest works, and where it is at. */
const { contest } = defineProps<{
  contest: { state: ContestState; rewards: string[] };
}>();
const { entry } = useMyContestEntry();

const STEPS = [
  {
    state: CONTEST_STATES.SUBMITTING,
    title: 'Design a minion',
    text: 'One card per player. Once it is submitted, everyone can see it, and you can still change it until the vote starts.'
  },
  {
    state: CONTEST_STATES.JUDGING,
    title: 'Vote for your favorites',
    text: `Everyone has ${CONTEST_VOTES_PER_PLAYER} votes, for ${CONTEST_VOTES_PER_PLAYER} different cards. You can change your votes until the end, and nobody sees the count before that.`
  },
  {
    state: CONTEST_STATES.FINISHED,
    title: 'The best card joins the game',
    text: `The card with the most votes is added to the game, and the top ${CONTEST_REWARDED_PLACES} get rewards.`
  }
];
</script>

<template>
  <aside class="rules" data-in="right" aria-labelledby="rules-title">
    <i class="px-frame px-cut" />
    <div class="scroll">
      <h2 id="rules-title">How it works</h2>
      <ol>
        <li
          v-for="step in STEPS"
          :key="step.state"
          :aria-current="step.state === contest.state ? 'step' : undefined"
        >
          <strong>{{ step.title }}</strong>
          {{ step.text }}
        </li>
      </ol>

      <h3>Rewards</h3>
      <ol v-if="contest.rewards.length" class="rewards">
        <li v-for="(reward, index) in contest.rewards" :key="index">
          <b>{{ index + 1 }}</b>
          {{ reward }}
        </li>
      </ol>
      <p v-else>
        The rewards of the top {{ CONTEST_REWARDED_PLACES }} will be announced
        soon.
      </p>

      <p v-if="entry?.submission?.isHidden" class="hidden-card" role="status">
        Your card was removed from the contest by the moderators.
      </p>
    </div>
  </aside>
</template>

<style scoped lang="postcss">
.rules {
  --frame-line: linear-gradient(#f0d29a99, #a9794b99);
  position: relative;
  isolation: isolate;
  align-self: start;
  display: flex;
  /* down to Play */
  max-height: calc(100dvh - 7rem - 15rem);
  .is-compact & {
    max-height: calc(100dvh - 6rem - 14.5rem);
  }
  > .scroll {
    flex: 1;
    margin: 0.4rem;
    padding: 1rem 1.2rem 1.2rem;
  }
}
h2 {
  font-size: 1.9rem;
}
h3 {
  margin-top: 1.4rem;
  font-size: 1.5rem;
}
ol {
  display: grid;
  gap: 0.7rem;
  margin-top: 0.9rem;
  padding: 0;
  list-style: none;
}
li,
p {
  font-size: 1.1rem;
  line-height: 1.4;
  color: var(--soft);
}
ol:not(.rewards) > li {
  padding: 0.6rem 0.9rem 0.7rem;
  strong {
    display: block;
    font-size: 1.2rem;
    color: var(--bone);
  }
  &[aria-current] {
    background: var(--raised);
    box-shadow: inset 0.25rem 0 0 var(--cyan);
    strong {
      color: var(--cyan);
    }
  }
}
p {
  margin-top: 0.5rem;
}
.rewards {
  gap: 0.4rem;
  > li {
    display: flex;
    gap: 0.7rem;
  }
  b {
    font: 800 1.4rem/1 var(--display);
    color: var(--gold);
  }
}
.hidden-card {
  margin-top: 1.2rem;
  color: #ff9aa4;
}
</style>
