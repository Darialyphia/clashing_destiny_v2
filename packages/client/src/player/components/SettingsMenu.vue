<script setup lang="ts">
import {
  PopoverRoot,
  PopoverTrigger,
  PopoverPortal,
  PopoverContent
} from 'reka-ui';
import { useLogout } from '@/auth/composables/useLogout.js';
import SettingsModal from './SettingsModal.vue';

const { mutate: logout } = useLogout();

const isMenuOpened = ref(false);
const isModalOpened = ref(false);

const openSettings = () => {
  isMenuOpened.value = false;
  isModalOpened.value = true;
};
</script>

<template>
  <PopoverRoot v-model:open="isMenuOpened">
    <PopoverTrigger as-child>
      <button class="settings" aria-label="Menu" />
    </PopoverTrigger>
    <PopoverPortal>
      <PopoverContent as-child side="left" align="start" :side-offset="20">
        <div class="settings-menu surface">
          <button @click="openSettings">Settings</button>
          <button @click="logout({})">Logout</button>
        </div>
      </PopoverContent>
    </PopoverPortal>
  </PopoverRoot>

  <SettingsModal v-model:is-opened="isModalOpened" />
</template>

<style scoped lang="postcss">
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
