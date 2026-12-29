<script setup lang="ts">
import { api } from '@game/api';
import { isDefined } from '@game/shared';
import { CARD_KINDS } from '@game/engine/src/card/card.enums';
import { CARDS_DICTIONARY } from '@game/engine/src/card/sets';
import { sortBy } from 'lodash-es';
import { assets } from '@/assets';
import { useAuthedQuery } from '@/auth/composables/useAuth';
import { useRecentCardChanges } from '@/balance/composables/useRecentCardChanges';
import { useFeatureFlag } from '@/feature-flag/composables/useFeatureFlag';
import { usePlay } from '@/client-v2/composables/usePlay';
import { useInstall } from '@/shared/composables/useInstall';
import { getMissionTitle } from '@/tutorial/onboarding/onboardingProgress';
import { useOnboardingProgress } from '@/tutorial/onboarding/useOnboarding';
import CardChanges from './home/CardChanges.vue';
import CardQuiz from './home/CardQuiz.vue';
import InstallInvite from './home/InstallInvite.vue';
import MissingCardsButton from './home/MissingCardsButton.vue';
import NewsCarousel from './home/NewsCarousel.vue';
import NewsTile from './home/NewsTile.vue';
import SceneSwitcher from './home/SceneSwitcher.vue';
import { useContestNews } from './home/useContestNews';

definePage({
  name: 'ClientV2Home',
  meta: {
    requiresAuth: true
  }
});

const { isInviteVisible } = useInstall();

// --- the quiz takes the place of the tiles in the queue, until it is closed
const { queue } = usePlay();
const isQuizClosed = ref(false);
watch(queue, () => {
  if (!queue.value) isQuizClosed.value = false;
});

// --- news: the last cards that were added, or the collection when there is none
const { days } = useRecentCardChanges();
const COLLECTION_CARDS = [
  'kaleos-xaan',
  'argeon-highmane',
  'lilithe-blightchaser'
];
const news = computed(() => {
  if (!days.value) return null;
  const added = days.value
    .flatMap(({ entries }) => entries)
    .filter(({ change }) => !change)
    .map(({ after }) => after);
  // minions first: their art is the most telling
  const cards = sortBy(added, ({ kind }) => kind !== CARD_KINDS.MINION);
  if (!cards.length) {
    return {
      title: 'Your collection',
      text: 'Browse your cards and build your decks',
      query: {},
      cards: COLLECTION_CARDS.map(id => CARDS_DICTIONARY[id]).filter(isDefined)
    };
  }
  const names = cards.slice(0, 2).map(({ name }) => name);
  return {
    title: cards.length === 1 ? 'New card' : `${cards.length} new cards`,
    text:
      cards.length > 2 ? `${names.join(', ')} and more` : names.join(' and '),
    query: { show: 'new' },
    cards: cards.slice(0, 3)
  };
});

// the contest comes first. Nothing until both are known: what is shown would change right away
const contestNews = useContestNews();
const newsSlides = computed(() => {
  if (!news.value || contestNews.value === undefined) return [];
  const slides = [{ id: 'cards', label: news.value.title }];
  if (contestNews.value) {
    slides.unshift({ id: 'contest', label: contestNews.value.title });
  }
  return slides;
});

const canGetMissingCards = useFeatureFlag('ALPHA_MISSING_CARDS_ACTION');

// --- packs
const { data: unopenedPacks, isLoading: arePacksLoading } = useAuthedQuery(
  api.cards.unopenedPacks,
  {}
);
const packCount = computed(() => unopenedPacks.value?.packs.length ?? 0);

// --- missions
const { progress } = useOnboardingProgress();
const mission = computed(() => {
  if (!progress.value) return null;
  const { nextMission, missions, completedCount } = progress.value;
  if (!nextMission) {
    return {
      title: 'Missions',
      text: 'Replay a battle',
      to: { name: 'ClientV2Learn' as const }
    };
  }
  return {
    title: getMissionTitle(nextMission),
    text: `Mission ${completedCount + 1} of ${missions.length}`,
    to: { name: 'TutorialMission' as const, params: { id: nextMission.id } }
  };
});
</script>

<template>
  <main class="home">
    <h1 class="sr-only">Home</h1>

    <CardQuiz v-if="queue && !isQuizClosed" @close="isQuizClosed = true" />
    <template v-else>
      <NewsCarousel
        v-if="news && newsSlides.length"
        v-slot="{ slideId }"
        class="news-place"
        data-in="left"
        :slides="newsSlides"
      >
        <NewsTile
          v-if="slideId === 'contest' && contestNews"
          class="tile"
          v-bind="contestNews"
        />
        <NewsTile
          v-else
          class="tile"
          :title="news.title"
          :text="news.text"
          :to="{ name: 'ClientV2Collection', query: news.query }"
          :cards="news.cards"
        />
      </NewsCarousel>

      <RouterLink
        v-if="!arePacksLoading"
        class="tile packs"
        data-in="left"
        style="--i: 1"
        :to="{ name: packCount ? 'ClientV2Packs' : 'ClientV2Shop' }"
      >
        <i class="px-frame px-cut" />
        <span class="pack-stack">
          <img
            v-for="n in 3"
            :key="n"
            :src="assets['ui/packs/core'].path"
            alt=""
          />
        </span>
        <span class="text">
          <template v-if="packCount">
            <strong>
              {{ packCount }} {{ packCount === 1 ? 'pack' : 'packs' }}
            </strong>
            <span>Ready to open</span>
          </template>
          <template v-else>
            <strong>Get packs</strong>
            <span>In the shop</span>
          </template>
        </span>
      </RouterLink>

      <RouterLink
        v-if="mission"
        class="tile mission"
        data-in="left"
        style="--i: 2"
        :to="mission.to"
      >
        <i class="px-frame px-cut" />
        <i
          class="px-cut mission-art"
          :style="{ backgroundImage: assets['backgrounds/ranked'].css }"
        />
        <span class="text">
          <strong>{{ mission.title }}</strong>
          <span>{{ mission.text }}</span>
        </span>
      </RouterLink>

      <MissingCardsButton v-if="canGetMissingCards" />
    </template>

    <SceneSwitcher />

    <!-- not while an opponent is being looked for -->
    <InstallInvite v-if="isInviteVisible && !queue" />
    <CardChanges v-else />
  </main>
</template>

<style scoped lang="postcss">
.home {
  /* the middle of the screen belongs to the champion, which must stay clickable */
  pointer-events: none;
  > * {
    pointer-events: auto;
  }
}

.tile {
  position: absolute;
  isolation: isolate;
  color: inherit;
  text-decoration: none;
  filter: drop-shadow(0 1rem 1.2rem rgb(from var(--ink) r g b / 0.5));
  transition:
    scale 0.5s var(--spring),
    filter 0.25s;
  --frame-line: linear-gradient(#f0d29a99, #a9794b99);
  &:hover {
    --frame-line: linear-gradient(#fff3d1, var(--gold));
    scale: 1.03;
    filter: drop-shadow(0 0 1.4rem #f0d29a73);
  }
  &:active {
    scale: 0.98;
  }
}
.text {
  position: absolute;
  inset: auto 1.6rem 1.35rem;
  strong {
    display: block;
    font: 700 2.1rem/1.05 var(--display);
  }
  > span {
    font-size: 1.1rem;
    color: var(--soft);
  }
}

.news-place {
  position: absolute;
  left: 3rem;
  top: 15.5rem;
  width: 31rem;
  height: 20rem;
}

.packs,
.mission {
  top: 41.5rem;
  width: 15rem;
  height: 14rem;
}
.packs {
  left: 3rem;
}
.mission {
  left: 19rem;
}

.pack-stack {
  position: absolute;
  left: 50%;
  top: -3.6rem;
  img {
    position: absolute;
    max-width: none;
    width: 11rem;
    margin-left: -5.5rem;
    transform-origin: 50% 90%;
    transition: transform 0.6s var(--spring);
    &:nth-child(1) {
      transform: rotate(-9deg);
      filter: brightness(0.6);
    }
    &:nth-child(2) {
      transform: rotate(9deg);
      filter: brightness(0.75);
    }
  }
  .packs:hover & img {
    &:nth-child(1) {
      transform: translateX(-1.6rem) rotate(-18deg);
    }
    &:nth-child(2) {
      transform: translateX(1.6rem) rotate(18deg);
    }
    &:nth-child(3) {
      transform: translateY(-1.2rem) scale(1.08);
    }
  }
}

.mission-art {
  position: absolute;
  inset: 0.16rem;
  z-index: -1;
  background-size: auto 125%;
  background-position: 65% 30%;
  &::after {
    content: '';
    position: absolute;
    inset: 0;
    background: linear-gradient(
      rgb(from var(--ink) r g b / 0) 30%,
      rgb(from var(--ink) r g b / 0.95) 75%
    );
  }
}

.is-compact {
  .news-place {
    top: 10.5rem;
    height: 17.5rem;
  }
  .packs,
  .mission {
    top: 32.5rem;
    height: 13.25rem;
  }
}
</style>
