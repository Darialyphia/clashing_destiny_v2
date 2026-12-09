<script setup lang="ts">
import BackButton from '@/shared/components/BackButton.vue';
import PageTitle from '@/shared/components/PageTitle.vue';
import FactionIcon from '@/card/components/FactionIcon.vue';
import MatchHistory from '@/profile/components/MatchHistory.vue';
import { useProfile } from '@/profile/composables/useProfile';
import { FACTIONS } from '@game/engine/src/card/factions/factions';

definePage({
  name: 'Profile',
  meta: {
    requiresAuth: true,
    wrapperClass: 'page-blur'
  }
});

const route = useRoute<'Profile'>();
const slug = computed(() => route.params.slug);

const { data: profile, error } = useProfile(slug);

const winRate = computed(() => {
  const rate = profile.value?.stats.winRate;
  return rate === null || rate === undefined ? '-' : `${Math.round(rate * 100)}%`;
});
</script>

<template>
  <div class="profile-page">
    <BackButton class="back-button" />

    <p v-if="error" class="state">This player could not be found.</p>
    <p v-else-if="!profile" class="state">Loading profile...</p>

    <template v-else>
      <header>
        <PageTitle :title="profile.username" />
      </header>

      <div class="content">
        <section class="stats">
          <div class="stat surface">
            <span class="label">MMR</span>
            <span class="value mmr">{{ Math.round(profile.mmr) }}</span>
          </div>
          <div class="stat surface">
            <span class="label">Games</span>
            <span class="value">{{ profile.stats.gamesPlayed }}</span>
          </div>
          <div class="stat surface">
            <span class="label">Wins</span>
            <span class="value">{{ profile.stats.wins }}</span>
          </div>
          <div class="stat surface">
            <span class="label">Win rate</span>
            <span class="value">{{ winRate }}</span>
          </div>
          <div class="stat surface">
            <span class="label">Most played</span>
            <span
              v-if="profile.stats.mostPlayedFactionId"
              class="value faction"
            >
              <FactionIcon :faction-id="profile.stats.mostPlayedFactionId" />
              {{ FACTIONS[profile.stats.mostPlayedFactionId].name }}
            </span>
            <span v-else class="value">-</span>
          </div>
        </section>

        <MatchHistory
          v-if="profile.canSeeMatchHistory"
          :key="profile.slug"
          :slug="profile.slug"
        />
        <p v-else class="private surface">
          Only {{ profile.username }}'s friends can see their match history.
        </p>
      </div>
    </template>
  </div>
</template>

<style scoped lang="postcss">
.profile-page {
  position: relative;
  display: grid;
  grid-template-rows: auto minmax(0, 1fr);
  gap: var(--size-3);
  height: 100dvh;
  padding: var(--size-6) var(--size-8) var(--size-6);
  overflow: hidden;
  background: url('@/assets/backgrounds/main-menu-overlay.png');
  background-size: 100% 100%;
}

.back-button {
  position: absolute;
  top: var(--size-6);
  left: var(--size-8);
  z-index: 1;
}

.state {
  grid-row: 1 / -1;
  place-self: center;
  color: var(--text-2);
}

.content {
  display: grid;
  grid-template-rows: auto minmax(0, 1fr);
  gap: var(--size-5);
  width: min(var(--size-xl), 100%);
  min-height: 0;
  margin-inline: auto;
}

.stats {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: var(--size-3);
  @screen lt-lg {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}

.stat {
  --pixel-scale: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--size-1);
}

.label {
  color: var(--text-2);
}

.value {
  font-size: var(--font-size-5);
  font-weight: var(--font-weight-7);
}

.mmr {
  color: var(--orange-2);
}

.faction {
  display: flex;
  align-items: center;
  gap: var(--size-2);
  font-size: var(--font-size-3);
}

.private {
  align-self: start;
  text-align: center;
  color: var(--text-2);
}
</style>
