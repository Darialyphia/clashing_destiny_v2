<script setup lang="ts">
import { useElementSize } from '@vueuse/core';
import { GIFT_STATES } from '@game/api';
import { assets } from '@/assets';
import { useMe } from '@/auth/composables/useMe';
import { useUnseenFriendNotificationsCount } from '@/friend/composables/useFriends';
import { useGifts } from '@/player/composables/useGifts';
import {
  SHOP_GEMS_CATEGORY,
  usePremiumCurrencyEnabled
} from '@/player/composables/usePremiumCurrency';
import { useInstall } from '@/shared/composables/useInstall';
import { useTweenedNumber } from '@/shared/composables/useTweenedNumber';
import { avatarOf } from '../avatars';
import { useDrawers } from '../composables/useDrawers';
import { useInstallAction } from '../composables/useInstallAction';

const { data: me } = useMe();
const route = useRoute();

const TABS = [
  { route: 'ClientV2Home', label: 'Home' },
  { route: 'ClientV2Collection', label: 'Collection' },
  { route: 'ClientV2Shop', label: 'Shop' },
  { route: 'ClientV2Learn', label: 'Learn' }
] as const;
// the rules are a part of Learn
const isCurrent = (tab: (typeof TABS)[number]['route']) =>
  route.name === tab ||
  (route.name === 'ClientV2Rules' && tab === 'ClientV2Learn');

const { value: gold, direction: goldDirection } = useTweenedNumber(
  () => me.value?.wallet.gold
);
const { value: gems, direction: gemsDirection } = useTweenedNumber(
  () => me.value?.wallet.premium
);
const { value: shards, direction: shardsDirection } = useTweenedNumber(
  () => me.value?.wallet.craftingShards
);
const areGemsSold = usePremiumCurrencyEnabled();
const gemsLink = computed(() => ({
  name: 'ClientV2Shop' as const,
  query: areGemsSold.value ? { category: SHOP_GEMS_CATEGORY } : {}
}));

// one marker slides from tab to tab
const nav = useTemplateRef('nav');
const { width } = useElementSize(nav);
const marker = ref({ left: 0, width: 0 });
watch(
  [() => route.name, width],
  () => {
    const tab = nav.value?.querySelector<HTMLElement>('[aria-current="page"]');
    // the pages without a tab have none to mark
    marker.value = tab
      ? { left: tab.offsetLeft, width: tab.offsetWidth }
      : { ...marker.value, width: 0 };
  },
  { flush: 'post' }
);

const { data: gifts } = useGifts();
const giftCount = computed(
  () =>
    gifts.value?.filter(gift => gift.state === GIFT_STATES.ISSUED).length ?? 0
);
const friendNotificationCount = useUnseenFriendNotificationsCount();
const { drawer, toggle } = useDrawers();

const { method: installMethod } = useInstall();
const install = useInstallAction();
</script>

<template>
  <header class="top-bar">
    <RouterLink
      v-if="me"
      class="profile"
      title="Your profile"
      :to="{ name: 'ClientV2Profile', params: { slug: me.slug } }"
    >
      <img :src="avatarOf(me.username)" alt="" />
      <span>
        <strong>{{ me.username }}</strong>
        <small>{{ Math.round(me.mmr).toLocaleString('en') }} MMR</small>
      </span>
    </RouterLink>
    <span v-else class="profile" />

    <nav ref="nav" aria-label="Main menu">
      <RouterLink
        v-for="tab in TABS"
        :key="tab.route"
        :to="{ name: tab.route }"
        :data-tab="tab.route"
        :aria-current="isCurrent(tab.route) ? 'page' : undefined"
      >
        {{ tab.label }}
      </RouterLink>
      <i
        class="marker"
        :style="{
          transform: `translateX(${marker.left}px)`,
          width: `${marker.width}px`
        }"
      />
    </nav>

    <div class="wallet">
      <template v-if="me">
        <RouterLink
          :class="goldDirection"
          :aria-label="`${me.wallet.gold} gold`"
          title="Gold"
          data-wallet="gold"
          :to="{ name: 'ClientV2Shop' }"
        >
          <img :src="assets['icons/currency-gold'].path" alt="" />
          {{ gold.toLocaleString('en') }}
        </RouterLink>
        <RouterLink
          :class="gemsDirection"
          :aria-label="`${me.wallet.premium} gems`"
          :title="areGemsSold ? 'Get gems' : 'Gems'"
          data-wallet="premium"
          :to="gemsLink"
        >
          <img :src="assets['icons/currency-gem'].path" alt="" />
          {{ gems.toLocaleString('en') }}
        </RouterLink>
        <RouterLink
          :class="shardsDirection"
          :aria-label="`${me.wallet.craftingShards} crafting shards`"
          title="Crafting shards"
          data-wallet="shards"
          :to="{ name: 'ClientV2Collection' }"
        >
          <img :src="assets['icons/currency-shard'].path" alt="" />
          {{ shards.toLocaleString('en') }}
        </RouterLink>
      </template>
    </div>

    <div class="tools">
      <button
        v-if="installMethod"
        title="Install the game"
        aria-label="Install the game"
        :aria-expanded="
          installMethod === 'prompt' ? undefined : drawer === 'install'
        "
        @click="install"
      >
        <span class="install-icon i-mdi-cellphone-arrow-down" />
      </button>
      <RouterLink
        title="Gifts"
        :aria-label="giftCount ? `Gifts, ${giftCount} to open` : 'Gifts'"
        :to="{ name: 'ClientV2Gifts' }"
      >
        <img :src="assets['icons/gift'].path" alt="" />
        <span v-if="giftCount" class="badge">{{ giftCount }}</span>
      </RouterLink>
      <button
        title="Friends"
        :aria-label="
          friendNotificationCount
            ? `Friends, ${friendNotificationCount} new`
            : 'Friends'
        "
        :aria-expanded="drawer === 'friends'"
        @click="toggle('friends')"
      >
        <img :src="assets['icons/friends'].path" alt="" />
        <span v-if="friendNotificationCount" class="badge">
          {{ friendNotificationCount }}
        </span>
      </button>
      <button
        title="Settings"
        aria-label="Settings"
        :aria-expanded="drawer === 'settings'"
        @click="toggle('settings')"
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
  padding-inline: max(3rem, var(--window-controls-left) + 1rem)
    max(3rem, var(--window-controls-right) + 1rem);
  display: flex;
  align-items: center;
  gap: 1.5rem;
}

.profile {
  display: flex;
  align-items: center;
  gap: 0.9rem;
  /* the menu doesn't move when the name arrives */
  min-width: 14rem;
  img {
    width: 4.2rem;
    transition: scale 0.5s var(--spring);
  }
  &:hover img {
    scale: 1.1;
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
  > a {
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
}
.wallet {
  margin-left: auto;
  display: flex;
  gap: 0.4rem;
  > a {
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
}
.tools > :is(a, button) {
  position: relative;
  display: grid;
  place-items: center;
  width: 3.4rem;
  height: 3.4rem;
  padding-inline: 0;
  transition: scale 0.4s var(--spring);
  &:hover {
    scale: 1.15;
    filter: brightness(1.25);
  }
  &:active {
    scale: 0.92;
  }
  &[aria-expanded='true'] {
    filter: drop-shadow(0 0 0.6rem var(--cyan)) brightness(1.25);
  }
}
.tools img {
  height: 2.8rem;
}
.install-icon {
  font-size: 2.1rem;
  color: var(--gold);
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
}
</style>
