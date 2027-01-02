<script setup lang="ts">
import { SliderRange, SliderRoot, SliderThumb, SliderTrack } from 'reka-ui';
import UiModal from '@/ui/components/UiModal.vue';
import FancyButton from '@/ui/components/FancyButton.vue';
import { useUserSettings } from '@/shared/composables/useUserSettings';
import { useAuth } from '@/auth/composables/useAuth';
import ChangePasswordForm from '@/auth/components/ChangePasswordForm.vue';
import DeleteAccountForm from '@/auth/components/DeleteAccountForm.vue';
import UiSwitch from '@/ui/components/UiSwitch.vue';
import {
  areNotificationsSupported,
  requestNotificationPermission
} from '@/utils/notifications';

const isOpened = defineModel<boolean>('isOpened', { required: true });

const { settings, save } = useUserSettings();
// the missions can be played without an account
const { sessionId } = useAuth();

const isChangingPassword = ref(false);
const isDeleteAccountOpened = ref(false);

const notificationError = ref<string | null>(null);
const onInitiativeNotificationChange = async (isEnabled?: boolean) => {
  notificationError.value = null;
  if (isEnabled) {
    const permission = await requestNotificationPermission();
    if (permission !== 'granted') {
      settings.value.gameplay.initiativeNotification = false;
      notificationError.value = areNotificationsSupported()
        ? 'Notifications are blocked: allow them in your browser settings.'
        : 'Your browser does not support notifications.';
      return;
    }
  }
  save();
};
</script>

<template>
  <UiModal
    v-model:is-opened="isOpened"
    title="Settings"
    description="Edit your settings"
    :style="{ '--ui-modal-size': 'var(--size-sm)' }"
  >
    <div class="settings surface">
      <h2>Settings</h2>

      <section>
        <h3>Sound</h3>
        <label class="volume">
          <span>Music</span>
          <SliderRoot
            v-model="settings.sound.musicVolume"
            :min="0"
            :max="100"
            :step="1"
            class="slider"
            @value-commit="save"
          >
            <SliderTrack class="slider-track">
              <SliderRange class="slider-range" />
            </SliderTrack>
            <SliderThumb class="slider-thumb" aria-label="Music volume" />
          </SliderRoot>
          <span class="volume-value">{{ settings.sound.musicVolume[0] }}</span>
        </label>
        <label class="volume">
          <span>Sound effects</span>
          <SliderRoot
            v-model="settings.sound.sfxVolume"
            :min="0"
            :max="100"
            :step="1"
            class="slider"
            @value-commit="save"
          >
            <SliderTrack class="slider-track">
              <SliderRange class="slider-range" />
            </SliderTrack>
            <SliderThumb
              class="slider-thumb"
              aria-label="Sound effects volume"
            />
          </SliderRoot>
          <span class="volume-value">{{ settings.sound.sfxVolume[0] }}</span>
        </label>
      </section>

      <section>
        <h3>Gameplay</h3>
        <label class="toggle">
          <UiSwitch
            v-model="settings.gameplay.autoPass"
            @update:model-value="save"
          />
          <span>Auto pass when I have nothing to do</span>
        </label>
        <label class="toggle">
          <UiSwitch
            v-model="settings.gameplay.initiativeNotification"
            @update:model-value="onInitiativeNotificationChange"
          />
          <span>Notify me when I get the initiative in the background</span>
        </label>
        <label class="toggle">
          <UiSwitch
            v-model="settings.gameplay.showEmotes"
            @update:model-value="save"
          />
          <span>Show the emotes of other players</span>
        </label>
        <p v-if="notificationError" class="notification-error">
          {{ notificationError }}
        </p>
      </section>

      <section v-if="sessionId">
        <h3>Privacy</h3>
        <label class="toggle">
          <UiSwitch
            v-model="settings.privacy.allowFriendsToSpectate"
            @update:model-value="save"
          />
          <span>Let friends spectate my games</span>
        </label>
      </section>

      <section v-if="sessionId">
        <h3>Account</h3>
        <div class="account-actions">
          <FancyButton
            size="sm"
            :text="isChangingPassword ? 'Cancel' : 'Change password'"
            @click="isChangingPassword = !isChangingPassword"
          />
          <FancyButton
            size="sm"
            variant="error"
            text="Delete account"
            @click="isDeleteAccountOpened = true"
          />
        </div>
        <ChangePasswordForm v-if="isChangingPassword" class="change-password" />
        <RouterLink :to="{ name: 'PrivacyPolicy' }" class="privacy-link">
          Privacy policy
        </RouterLink>
      </section>

      <footer>
        <FancyButton text="Close" @click="isOpened = false" />
      </footer>
    </div>
  </UiModal>

  <UiModal
    v-model:is-opened="isDeleteAccountOpened"
    title="Delete account"
    description="Permanently delete your account"
    :style="{ '--ui-modal-size': 'var(--size-sm)' }"
  >
    <div class="surface delete-account">
      <h2>Delete your account?</h2>
      <DeleteAccountForm @cancel="isDeleteAccountOpened = false" />
    </div>
  </UiModal>
</template>

<style scoped lang="postcss">
.settings {
  display: flex;
  flex-direction: column;
  gap: var(--size-5);
}

h2 {
  font-size: var(--font-size-4);
  text-align: center;
}

h3 {
  font-size: var(--font-size-2);
  font-weight: var(--font-weight-6);
  color: var(--orange-2);
  margin-bottom: var(--size-3);
}

.volume {
  display: grid;
  grid-template-columns: auto 1fr 3ch;
  align-items: center;
  gap: var(--size-4);
}

.volume + .volume {
  margin-block-start: var(--size-3);
}

.toggle {
  display: flex;
  align-items: center;
  gap: var(--size-3);
}

.toggle + .toggle {
  margin-block-start: var(--size-3);
}

.notification-error {
  margin-block-start: var(--size-2);
  color: var(--red-5);
  font-size: var(--font-size-0);
}

.volume-value {
  text-align: right;
  font-variant-numeric: tabular-nums;
}

footer {
  display: flex;
  justify-content: center;
}

.account-actions {
  display: flex;
  gap: var(--size-3);
}

.change-password {
  margin-block-start: var(--size-4);
}

.privacy-link {
  display: inline-block;
  margin-block-start: var(--size-3);
  text-decoration: underline;
  color: var(--blue-4);
}

.delete-account {
  display: flex;
  flex-direction: column;
  gap: var(--size-4);
}

.slider {
  position: relative;
  display: flex;
  align-items: center;
  user-select: none;
  touch-action: none;
  height: 20px;
}

.slider-track {
  background-color: var(--gray-7);
  position: relative;
  flex-grow: 1;
  border-radius: var(--radius-pill);
  height: 3px;
}

.slider-range {
  position: absolute;
  background-color: white;
  border-radius: var(--radius-pill);
  height: 100%;
}

.slider-thumb {
  display: block;
  width: var(--size-4);
  height: var(--size-4);
  background-color: white;
  border-radius: var(--radius-3);
  &:hover {
    background-color: var(--primary);
  }
  &:focus {
    outline: none;
    box-shadow: 0 0 0 5px var(--primary-dark);
  }
}
</style>
