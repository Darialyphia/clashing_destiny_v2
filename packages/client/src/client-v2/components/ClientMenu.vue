<script setup lang="ts">
import { PopoverContent, PopoverRoot, PopoverTrigger } from 'reka-ui';
import { assets } from '@/assets';
import { useLogout } from '@/auth/composables/useLogout';
import SettingsModal from '@/player/components/SettingsModal.vue';

const { mutate: logout, isLoading: isLoggingOut } = useLogout();

const isOpened = ref(false);
const isSettingsOpened = ref(false);
const openSettings = () => {
  isOpened.value = false;
  isSettingsOpened.value = true;
};
</script>

<template>
  <PopoverRoot v-model:open="isOpened">
    <PopoverTrigger as-child>
      <button title="Menu" aria-label="Menu">
        <img :src="assets['icons/settings'].path" alt="" />
      </button>
    </PopoverTrigger>
    <PopoverContent as-child side="bottom" align="end" :side-offset="8">
      <div class="menu">
        <i class="px-frame px-cut" />
        <button @click="openSettings">Settings</button>
        <RouterLink :to="{ name: 'ClientHome' }">
          Back to the current UI
        </RouterLink>
        <button :disabled="isLoggingOut" @click="logout({})">Log out</button>
      </div>
    </PopoverContent>
  </PopoverRoot>
  <SettingsModal v-model:is-opened="isSettingsOpened" />
</template>

<style scoped lang="postcss">
.menu {
  isolation: isolate;
  display: grid;
  min-width: 16rem;
  padding: 0.7rem 0;
  font-size: 1.2rem;
  font-weight: 700;
  outline: none;
  animation: v2-in 0.4s var(--spring);
  --from: 0 -1rem;
  > :is(a, button) {
    padding: 0.7rem 1.5rem;
    &:hover {
      background: var(--raised);
      color: white;
    }
    &:focus-visible {
      outline-offset: -0.3rem;
    }
  }
}
</style>
