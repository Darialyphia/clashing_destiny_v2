<script setup lang="ts">
import { useElementSize } from '@vueuse/core';
import { assets } from '@/assets';
import { useTweenedNumber } from '@/shared/composables/useTweenedNumber';
import { PLAYER } from './prototypeData';
import { findPlayer } from './prototypePlayers';
import { usePrototype, type Section } from './usePrototype';

const {
  section,
  goTo,
  isChoosingMode,
  drawer,
  toggleDrawer,
  profileName,
  openProfile,
  social,
  collectionFilter,
  wallet,
  packs,
  giftsToOpen
} = usePrototype();

const TABS: { id: Section; label: string }[] = [
  { id: 'home', label: 'Home' },
  { id: 'collection', label: 'Collection' },
  { id: 'shop', label: 'Shop' },
  { id: 'learn', label: 'Learn' }
];
const openTab = (id: Section) => {
  collectionFilter.value = 'all';
  goTo(id);
};

const { value: gold, direction: goldDirection } = useTweenedNumber(
  () => wallet.gold
);
const { value: gems, direction: gemsDirection } = useTweenedNumber(
  () => wallet.gems
);
const { value: shards, direction: shardsDirection } = useTweenedNumber(
  () => wallet.shards
);

// one marker slides from tab to tab
const nav = useTemplateRef('nav');
const { width } = useElementSize(nav);
const marker = ref({ left: 0, width: 0 });
watch(
  [section, width],
  () => {
    const tab = nav.value?.querySelector<HTMLElement>('[aria-current="page"]');
    // the pages without a tab have none to mark
    marker.value = tab
      ? { left: tab.offsetLeft, width: tab.offsetWidth }
      : { ...marker.value, width: 0 };
  },
  { flush: 'post' }
);

const player = findPlayer(PLAYER.name)!;
const isOwnProfile = computed(
  () => section.value === 'profile' && profileName.value === PLAYER.name
);
// what waits for an answer matters more than who is there
const { notificationCount } = social;
const onlineCount = computed(
  () => social.friends.value.filter(({ status }) => status !== 'offline').length
);
</script>

<template>
  <header class="top-bar">
    <button
      class="profile"
      title="Your profile"
      :aria-current="isOwnProfile ? 'page' : undefined"
      @click="openProfile(PLAYER.name)"
    >
      <img :src="assets[`avatars/${PLAYER.avatar}`].path" alt="" />
      <span>
        <strong>{{ PLAYER.name }}</strong>
        <small>{{ player.mmr.toLocaleString('en') }} MMR</small>
      </span>
    </button>

    <nav ref="nav" :class="{ 'is-dimmed': isChoosingMode }">
      <button
        v-for="tab in TABS"
        :id="`proto-tab-${tab.id}`"
        :key="tab.id"
        :aria-current="section === tab.id ? 'page' : undefined"
        @click="openTab(tab.id)"
      >
        {{ tab.label }}
        <span
          v-if="tab.id === 'home' && section !== 'home' && packs > 0"
          class="dot"
        />
      </button>
      <i
        class="marker"
        :style="{
          transform: `translateX(${marker.left}px)`,
          width: `${marker.width}px`
        }"
      />
    </nav>

    <div class="wallet">
      <button
        id="proto-gold"
        :class="goldDirection"
        :aria-label="`${wallet.gold} gold`"
        @click="openTab('shop')"
      >
        <img :src="assets['icons/currency-gold'].path" alt="" />
        {{ gold.toLocaleString('en') }}
      </button>
      <button
        id="proto-gems"
        :class="gemsDirection"
        :aria-label="`${wallet.gems} gems`"
        @click="openTab('shop')"
      >
        <img :src="assets['icons/currency-gem'].path" alt="" />
        {{ gems.toLocaleString('en') }}
      </button>
      <button
        id="proto-shards"
        :class="shardsDirection"
        :aria-label="`${wallet.shards} crafting shards`"
        title="Crafting shards"
        @click="openTab('collection')"
      >
        <img :src="assets['icons/currency-shard'].path" alt="" />
        {{ shards.toLocaleString('en') }}
      </button>
    </div>

    <div class="tools">
      <button
        :aria-label="`Gifts, ${giftsToOpen.length} to open`"
        :aria-current="section === 'gifts' ? 'page' : undefined"
        @click="goTo('gifts')"
      >
        <img :src="assets['icons/gift'].path" alt="" />
        <span v-if="giftsToOpen.length" class="badge">
          {{ giftsToOpen.length }}
        </span>
      </button>
      <button
        :aria-label="`Friends, ${onlineCount} online${notificationCount ? `, ${notificationCount} new` : ''}`"
        :aria-expanded="drawer === 'friends'"
        @click="toggleDrawer('friends')"
      >
        <img :src="assets['icons/friends'].path" alt="" />
        <span v-if="notificationCount" class="badge">
          {{ notificationCount }}
        </span>
        <span v-else-if="onlineCount" class="badge online">
          {{ onlineCount }}
        </span>
      </button>
      <button
        aria-label="Settings"
        :aria-expanded="drawer === 'settings'"
        @click="toggleDrawer('settings')"
      >
        <img :src="assets['icons/settings'].path" alt="" />
      </button>
    </div>
  </header>
</template>

<style scoped lang="postcss">
.top-bar {
  position: absolute;
  z-index: 30;
  top: 0;
  inset-inline: 0;
  height: 6rem;
  padding-inline: 3rem;
  display: flex;
  align-items: center;
  gap: 1.5rem;
}

.profile {
  display: flex;
  align-items: center;
  gap: 0.9rem;
  img {
    width: 4.2rem;
    transition: scale 0.5s var(--spring);
  }
  &:hover img {
    scale: 1.1;
  }
  &[aria-current] img {
    filter: drop-shadow(0 0 0.6rem var(--cyan));
  }
  strong {
    display: block;
    font: 700 1.6rem/1 var(--display);
  }
  small {
    font-size: 0.95rem;
    color: var(--gold);
    font-variant-numeric: tabular-nums;
  }
}

nav {
  position: relative;
  display: flex;
  margin-left: 1.5rem;
  transition: opacity 0.3s;
  > button {
    position: relative;
    padding: 1.1rem 1.6rem;
    font: 600 1.65rem/1 var(--display);
    color: var(--soft);
    text-shadow: 0 0.12rem 0.5rem var(--ink);
    transition:
      color 0.2s,
      translate 0.4s var(--spring);
    &:hover {
      color: white;
      translate: 0 -0.15rem;
    }
    &:active {
      translate: 0 0.15rem;
    }
    &[aria-current] {
      color: white;
    }
  }
}
.marker {
  position: absolute;
  left: 0;
  bottom: 0;
  height: 0.25rem;
  background: linear-gradient(90deg, #0000, var(--cyan) 30% 70%, #0000);
  filter: drop-shadow(0 0 0.5rem var(--cyan));
  transition:
    transform 0.6s var(--spring),
    width 0.4s var(--ease-out-3);
  .is-dimmed & {
    opacity: 0;
  }
}
.dot {
  position: absolute;
  top: 0.8rem;
  right: 0.9rem;
  width: 0.5rem;
  aspect-ratio: 1;
  background: var(--blossom);
  rotate: 45deg;
}

.wallet {
  margin-left: auto;
  display: flex;
  gap: 0.4rem;
  > button {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    padding: 0.5rem 0.9rem;
    font-size: 1.3rem;
    font-weight: 900;
    font-variant-numeric: tabular-nums;
    text-shadow: 0 0.12rem 0.3rem var(--ink);
    transition:
      color 0.3s,
      scale 0.4s var(--spring);
    &:hover {
      scale: 1.06;
    }
    &.down {
      color: #ff9a8c;
      scale: 0.94;
    }
    &.up {
      color: #8dffb0;
      scale: 1.12;
    }
  }
  img {
    height: 1.9rem;
  }
}

.tools {
  display: flex;
  gap: 0.5rem;
  > button {
    position: relative;
    display: grid;
    place-items: center;
    width: 3.4rem;
    height: 3.4rem;
    transition: scale 0.4s var(--spring);
    &:hover {
      scale: 1.15;
      filter: brightness(1.25);
    }
    &:active {
      scale: 0.92;
    }
  }
  img {
    height: 2.1rem;
  }
  > :is([aria-current], [aria-expanded='true']) {
    filter: drop-shadow(0 0 0.6rem var(--cyan)) brightness(1.25);
  }
}
.badge {
  position: absolute;
  top: 0;
  right: 0;
  min-width: 1.35rem;
  padding: 0.1rem 0.3rem;
  font-size: 0.9rem;
  font-weight: 900;
  line-height: 1.2;
  text-align: center;
  color: white;
  background: #c8326f;
  &.online {
    background: #1d8a55;
  }
}
</style>
