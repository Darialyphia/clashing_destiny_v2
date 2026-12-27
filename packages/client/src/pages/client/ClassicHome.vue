<script setup lang="ts">
import { GIFT_STATES } from '@game/api';
import { useMe } from '@/auth/composables/useMe';
import PlayerBadge from '@/player/components/PlayerBadge.vue';
import MainMenu from './MainMenu.vue';
import { useGifts } from '@/player/composables/useGifts.js';
import PlayerCurrencies from '@/player/components/PlayerCurrencies.vue';
import BoosterPacksLink from '@/card/components/pack/BoosterPacksLink.vue';
import SettingsMenu from '@/player/components/SettingsMenu.vue';
import BalanceChanges from '@/balance/components/BalanceChanges.vue';

const emit = defineEmits<{ enterOverworld: [] }>();

const { data: me } = useMe();

const { data: gifts } = useGifts();
const unclaimedGiftsCount = computed(() => {
  return (
    gifts.value?.filter(gift => gift.state === GIFT_STATES.ISSUED).length ?? 0
  );
});
</script>

<template>
  <div class="client-home-page">
    <MainMenu />

    <BoosterPacksLink />

    <BalanceChanges class="balance-changes" />

    <PlayerBadge
      v-if="me"
      :name="me.username"
      :slug="me.slug"
      class="flex gap-3 absolute top-4 left-8"
    >
      <div class="mmr dual-text" :data-text="`MMR ${Math.round(me.mmr)}`">
        MMR {{ Math.round(me.mmr) }}
      </div>
    </PlayerBadge>

    <PlayerCurrencies class="absolute top-6 right-8" />

    <div class="side-menu">
      <RouterLink :to="{ name: 'Gifts' }" class="gifts">
        <span class="gift-chip" v-if="unclaimedGiftsCount > 0">
          {{ unclaimedGiftsCount }}
        </span>
      </RouterLink>
      <SettingsMenu />
    </div>

    <div class="experiments">
      <button class="overworld-button" @click="emit('enterOverworld')">
        Try the overworld
        <span>Experimental</span>
      </button>
      <RouterLink :to="{ name: 'ClientV2Home' }">Back to the new UI</RouterLink>
    </div>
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
/* between the currencies and the overworld button, next to the side menu */
.balance-changes {
  position: absolute;
  top: var(--size-11);
  right: calc(var(--size-8) + var(--size-11));
  max-height: calc(100dvh - var(--size-11) - var(--size-12));
  /* it would cover the menu and the booster packs */
  @media (width < 78rem) {
    display: none;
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

.experiments {
  position: absolute;
  bottom: var(--size-8);
  right: var(--size-8);
  display: flex;
  gap: var(--size-3);
  > * {
    display: flex;
    align-items: center;
    gap: var(--size-2);
    padding: var(--size-2) var(--size-4);
    background: #000000aa;
    border-radius: var(--radius-pill);
    &:hover {
      color: var(--primary);
    }
  }
}
.overworld-button {
  > span {
    font-size: var(--font-size-00);
    color: var(--text-3);
  }
  /* the overworld is played with a keyboard */
  @media (pointer: coarse) {
    display: none;
  }
}
</style>
