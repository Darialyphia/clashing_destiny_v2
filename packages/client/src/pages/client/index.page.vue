<script setup lang="ts">
import { GIFT_STATES } from '@game/api';
import { useMe } from '@/auth/composables/useMe';
import PlayerBadge from '@/player/components/PlayerBadge.vue';
import MainMenu from './MainMenu.vue';
import { useGifts } from '@/player/composables/useGifts.js';
import { useLogout } from '@/auth/composables/useLogout.js';
import PlayerCurrencies from '@/player/components/PlayerCurrencies.vue';
import BoosterPacksLink from '@/card/components/pack/BoosterPacksLink.vue';
import SettingsModal from '@/player/components/SettingsModal.vue';
import {
  PopoverRoot,
  PopoverTrigger,
  PopoverPortal,
  PopoverContent
} from 'reka-ui';

definePage({
  name: 'ClientHome',
  meta: {
    requiresAuth: true
  }
});

const { data: me } = useMe();

const { data: gifts } = useGifts();
const unclaimedGiftsCount = computed(() => {
  return (
    gifts.value?.filter(gift => gift.state === GIFT_STATES.ISSUED).length ?? 0
  );
});

const { mutate: logout } = useLogout();

const isSettingsMenuOpened = ref(false);
const isSettingsModalOpened = ref(false);

const openSettings = () => {
  isSettingsMenuOpened.value = false;
  isSettingsModalOpened.value = true;
};
</script>

<template>
  <div class="client-home-page">
    <MainMenu />

    <BoosterPacksLink />

    <PlayerBadge
      v-if="me"
      :name="me.username"
      class="flex gap-3 absolute top-4 left-8"
    >
      <div class="mmr">MMR {{ Math.round(me.mmr) }}</div>
    </PlayerBadge>

    <PlayerCurrencies class="absolute top-6 right-8" />

    <div class="side-menu">
      <RouterLink :to="{ name: 'Gifts' }" class="gifts">
        <span class="gift-chip" v-if="unclaimedGiftsCount > 0">
          {{ unclaimedGiftsCount }}
        </span>
      </RouterLink>
      <PopoverRoot v-model:open="isSettingsMenuOpened">
        <PopoverTrigger as-child>
          <button class="settings" aria-label="Menu" />
        </PopoverTrigger>
        <PopoverPortal>
          <PopoverContent
            as-child
            side="left"
            align="start"
            :side-offset="20"
          >
            <div class="settings-menu surface">
              <button @click="openSettings">Settings</button>
              <button @click="logout({})">Logout</button>
            </div>
          </PopoverContent>
        </PopoverPortal>
      </PopoverRoot>
    </div>

    <SettingsModal v-model:is-opened="isSettingsModalOpened" />
  </div>
</template>

<style scoped lang="postcss">
.client-home-page {
  transform-style: preserve-3d;
  perspective: 1300px;
  height: 100dvh;
  z-index: 0;
  background: url('@/assets/backgrounds/main-menu-overlay.png');
  background-size: 100% 100%;
}

.mmr {
  font-size: var(--font-size-2);
  font-weight: var(--font-weight-6);
  color: var(--orange-2);
  text-shadow: 0 2px 4px rgba(0, 0, 0, 0.5);
}

.side-menu {
  position: absolute;
  top: var(--size-11);
  right: calc(var(--size-8));
  display: flex;
  flex-direction: column;
  gap: var(--size-3);
  background: #000000aa;
  padding: var(--size-4) var(--size-3);
  border-radius: var(--radius-pill);
  > *:hover {
    filter: brightness(1.3);
  }
}
.gifts {
  width: 32px;
  height: 32px;
  background-image: url('@/assets/icons/gift.png');
  background-size: cover;
  position: relative;
}

.gift-chip {
  margin-left: var(--size-1);
  padding-left: var(--size-2);
  padding-right: var(--size-2);
  padding-top: var(--size-05);
  padding-bottom: var(--size-05);
  font-size: var(--font-size-0);
  font-weight: 500;
  background-color: var(--red-8);
  color: white;
  border-radius: var(--radius-round);
  position: absolute;
  top: -10px;
  right: -10px;
  @screen lt-lg {
    font-size: var(--font-size-00);
  }
}

.settings {
  width: 32px;
  height: 32px;
  background-image: url('@/assets/icons/settings.png');
  background-size: cover;
}
.settings-menu {
  display: flex;
  flex-direction: column;
  gap: var(--size-3);
  min-width: 160px;
  > button {
    padding: 0;
    text-align: left;
    &:hover {
      color: var(--yellow-4);
    }
  }
}
</style>
