<script setup lang="ts">
import { useRouteQuery } from '@vueuse/router';
import { CONTEST_STATES, type ContestSubmission } from '@game/api';
import {
  useContest,
  useContestSubmissions,
  useMyContestEntry
} from '@/contest/composables/useContest';
import { useStage } from '@/client-v2/composables/useStage';
import ContestEditor from './ContestEditor.vue';
import ContestGallery from './ContestGallery.vue';
import ContestResults from './ContestResults.vue';
import ContestRules from './ContestRules.vue';
import SubmissionInspector from './SubmissionInspector.vue';

/** The card design contest: what it is about, the player's card, and everybody else's. */
definePage({
  name: 'ClientV2Contest',
  meta: {
    requiresAuth: true
  }
});

const { playSound } = useStage();
const { contest } = useContest();
const { submissions } = useContestSubmissions();
const { entry, error: entryError } = useMyContestEntry();

const VIEWS = {
  editor: 'Your card',
  results: 'Results',
  gallery: 'All cards'
};
type ViewId = keyof typeof VIEWS;
const viewIds = computed<ViewId[]>(() => {
  if (contest.value?.state === CONTEST_STATES.SUBMITTING) {
    return ['editor', 'gallery'];
  }
  if (contest.value?.state === CONTEST_STATES.FINISHED) {
    return ['results', 'gallery'];
  }
  return ['gallery'];
});
// in the url, like the card that is looked at: players can share both
const chosenView = useRouteQuery<string | undefined>('view');
const view = computed(
  () => viewIds.value.find(id => id === chosenView.value) ?? viewIds.value[0]
);
const select = (id: ViewId) => {
  if (view.value === id) return;
  chosenView.value = id;
  playSound('whoosh2');
};

const inspectedId = useRouteQuery<string | undefined>('card');
const inspected = computed(() =>
  submissions.value?.find(({ id }) => id === inspectedId.value)
);
const inspect = (id: ContestSubmission['id']) => {
  inspectedId.value = id;
  playSound('whoosh');
};
</script>

<template>
  <main class="contest">
    <template v-if="contest">
      <section class="content">
        <header data-in>
          <h1>{{ contest.name }}</h1>
          <nav v-if="viewIds.length > 1" aria-label="Contest">
            <button
              v-for="id in viewIds"
              :key="id"
              :aria-pressed="view === id"
              @click="select(id)"
            >
              {{ VIEWS[id] }}
              <small v-if="id === 'gallery' && submissions">
                {{ submissions.length }}
              </small>
            </button>
          </nav>
        </header>

        <ContestGallery v-if="view === 'gallery'" @inspect="inspect" />
        <ContestResults
          v-else-if="view === 'results'"
          :rewards="contest.rewards"
          @inspect="inspect"
        />
        <ContestEditor
          v-else-if="entry"
          :key="contest.id"
          :contest-id="contest.id"
          :submission="entry.submission"
        />
        <p v-else-if="entryError" class="message" role="alert">
          Your card could not be loaded. Reload the page to try again.
        </p>
      </section>

      <ContestRules :contest="contest" />
    </template>
    <p v-else-if="contest === null" class="message">
      There is no contest at the moment.
      <RouterLink class="link" :to="{ name: 'ClientV2Home' }">
        Back to the home page
      </RouterLink>
    </p>

    <Transition name="overlay">
      <SubmissionInspector
        v-if="inspected"
        :key="inspected.id"
        :submission="inspected"
        @close="inspectedId = undefined"
      />
    </Transition>
  </main>
</template>

<style scoped lang="postcss">
.contest {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 27rem;
  grid-template-rows: minmax(0, 1fr);
  column-gap: 2.5rem;
  padding: 7rem 3rem 0;
  .is-compact & {
    padding-top: 6rem;
  }
  /* the card up close covers the Play button */
  &:has(.inspector) {
    z-index: 25;
  }
}
.content {
  display: flex;
  flex-direction: column;
  min-height: 0;
}
header {
  display: flex;
  align-items: center;
  gap: 2rem;
  min-height: 3.6rem;
  margin-bottom: 1rem;
}
h1 {
  font-size: 3rem;
}
nav {
  display: flex;
  gap: 0.35rem;
  button {
    padding: 0.7rem 1.2rem;
    font-size: 1.25rem;
    font-weight: 700;
    white-space: nowrap;
    background: var(--surface);
    &:hover {
      background: var(--raised);
    }
    &[aria-pressed='true'] {
      color: var(--ink);
      background: var(--cyan);
    }
  }
  small {
    margin-left: 0.3rem;
    font-size: 1.05rem;
    opacity: 0.75;
  }
}
.message {
  grid-column: 1 / -1;
  padding-top: 6rem;
  font-size: 1.4rem;
  text-align: center;
}
.overlay-enter-active,
.overlay-leave-active {
  transition: opacity 0.2s;
}
.overlay-enter-from,
.overlay-leave-to {
  opacity: 0;
}
</style>
