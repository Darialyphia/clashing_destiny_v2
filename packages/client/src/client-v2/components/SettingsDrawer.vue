<script setup lang="ts">
import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from '@game/api';
import { useChangePassword } from '@/auth/composables/useChangePassword';
import { useDeleteAccount } from '@/auth/composables/useDeleteAccount';
import { useLogout } from '@/auth/composables/useLogout';
import { rememberHome } from '@/shared/composables/useHomeRoute';
import { useUserSettings } from '@/shared/composables/useUserSettings';
import { useToast } from '@/ui/composables/useToast';
import { getErrorMessage } from '@/utils/formatters';
import {
  areNotificationsSupported,
  requestNotificationPermission
} from '@/utils/notifications';
import { useDrawers } from '../composables/useDrawers';
import { useScene } from '../composables/useScene';
import { useStage } from '../composables/useStage';
import { SCENE_IDS, SCENES } from '../scenes';
import Drawer from './Drawer.vue';

const { playSound } = useStage();
const { drawer } = useDrawers();
const { settings, save } = useUserSettings();
const { add: addToast } = useToast();
const { sceneId, selectScene } = useScene();

const volume = computed({
  get: () => settings.value.sound.sfxVolume[0],
  set: value => {
    settings.value.sound.sfxVolume = [value];
  }
});
const onVolumeChange = () => {
  save();
  playSound('sfx_unit_deploy');
};
const onToggle = () => {
  save();
  playSound('sfx_ui_tab_in');
};

const notificationProblem = ref<string | null>(null);
const onNotificationToggle = async () => {
  notificationProblem.value = null;
  const { gameplay } = settings.value;
  if (
    gameplay.initiativeNotification &&
    (await requestNotificationPermission()) !== 'granted'
  ) {
    gameplay.initiativeNotification = false;
    notificationProblem.value = areNotificationsSupported()
      ? 'Notifications are blocked: allow them in your browser’s settings.'
      : 'Your browser doesn’t support notifications.';
    playSound('sfx_ui_error');
    return;
  }
  onToggle();
};

// --- the account: one thing at a time takes the whole panel
const step = ref<'settings' | 'password' | 'delete'>('settings');
const form = reactive({ current: '', next: '', confirmation: '' });
const problem = ref<{ field: keyof typeof form; text: string } | null>(null);
const {
  mutate: changePassword,
  error: passwordError,
  isLoading: isChangingPassword
} = useChangePassword(() => {
  openStep('settings');
  addToast({
    title: 'Password changed',
    description: 'Your other devices have been signed out',
    variant: 'success'
  });
});
const router = useRouter();
const goToOldUi = () => {
  rememberHome('ClientHome');
  router.push({ name: 'ClientHome' });
};
const {
  mutate: deleteAccount,
  error: deleteError,
  isLoading: isDeleting
} = useDeleteAccount(() => {
  router.push({ name: 'Home' });
});
const { mutate: logOut, isLoading: isLoggingOut } = useLogout();

const openStep = (next: typeof step.value) => {
  step.value = next;
  problem.value = null;
  passwordError.value = null;
  deleteError.value = null;
  Object.assign(form, { current: '', next: '', confirmation: '' });
};
watch(drawer, () => {
  openStep('settings');
  notificationProblem.value = null;
});

const FIELDS = [
  {
    id: 'current',
    label: 'Current password',
    autocomplete: 'current-password'
  },
  { id: 'next', label: 'New password', autocomplete: 'new-password' },
  {
    id: 'confirmation',
    label: 'New password again',
    autocomplete: 'new-password'
  }
] as const;
const findProblem = (): typeof problem.value => {
  if (!form.current) {
    return { field: 'current', text: 'Enter your current password' };
  }
  if (form.next.length < PASSWORD_MIN_LENGTH) {
    return {
      field: 'next',
      text: `At least ${PASSWORD_MIN_LENGTH} characters`
    };
  }
  if (form.next.length > PASSWORD_MAX_LENGTH) {
    return { field: 'next', text: `At most ${PASSWORD_MAX_LENGTH} characters` };
  }
  if (form.next !== form.confirmation) {
    return { field: 'confirmation', text: 'The passwords don’t match' };
  }
  return null;
};
const onPasswordSubmit = async () => {
  problem.value = findProblem();
  const isChanged =
    !problem.value &&
    (await changePassword({
      currentPassword: form.current,
      newPassword: form.next
    }));
  if (!isChanged) playSound('sfx_ui_error');
};
</script>

<template>
  <Drawer name="settings" label="Settings">
    <div v-if="step === 'settings'" class="content scroll">
      <h2>Settings</h2>

      <section>
        <h3>Sound</h3>
        <label class="volume">
          Sound effects
          <input
            v-model.number="volume"
            type="range"
            min="0"
            max="100"
            :style="{ '--filled': `${volume}%` }"
            @change="onVolumeChange"
          />
          <output>{{ volume }}</output>
        </label>
      </section>

      <section>
        <h3 id="scene-title">Main menu scene</h3>
        <div class="scenes" role="group" aria-labelledby="scene-title">
          <button
            v-for="id in SCENE_IDS"
            :key="id"
            :aria-pressed="id === sceneId"
            @click="selectScene(id)"
          >
            <span class="px-cut">
              <img class="px-cut" :src="SCENES[id].preview" alt="" />
            </span>
            {{ SCENES[id].name }}
          </button>
        </div>
      </section>

      <section>
        <h3>Gameplay</h3>
        <label class="toggle">
          Pass for me when I have nothing to do
          <input
            v-model="settings.gameplay.autoPass"
            type="checkbox"
            role="switch"
            @change="onToggle"
          />
        </label>
        <label class="toggle">
          Notify me when I get the initiative while I’m away
          <input
            v-model="settings.gameplay.initiativeNotification"
            type="checkbox"
            role="switch"
            @change="onNotificationToggle"
          />
        </label>
        <p v-if="notificationProblem" class="problem" role="alert">
          {{ notificationProblem }}
        </p>
      </section>

      <section>
        <h3>Privacy</h3>
        <label class="toggle">
          Let friends watch my games
          <input
            v-model="settings.privacy.allowFriendsToSpectate"
            type="checkbox"
            role="switch"
            @change="onToggle"
          />
        </label>
      </section>

      <section>
        <h3>Account</h3>
        <div class="account">
          <button class="btn px-cut" @click="openStep('password')">
            Change password
          </button>
          <button
            class="btn px-cut"
            :disabled="isLoggingOut"
            @click="logOut({})"
          >
            Log out
          </button>
        </div>
        <div class="links">
          <RouterLink :to="{ name: 'PrivacyPolicy' }" class="link">
            Privacy policy
          </RouterLink>
          <button class="delete" @click="openStep('delete')">
            Delete account
          </button>
        </div>
      </section>

      <button class="old-ui" @click="goToOldUi">Back to the old UI</button>
    </div>

    <form
      v-else-if="step === 'password'"
      class="content scroll"
      novalidate
      @submit.prevent="onPasswordSubmit"
    >
      <h2>Change password</h2>
      <label v-for="field in FIELDS" :key="field.id" class="password">
        {{ field.label }}
        <input
          v-model="form[field.id]"
          class="field"
          type="password"
          :autocomplete="field.autocomplete"
          :aria-invalid="problem?.field === field.id"
          @input="problem = null"
        />
        <em v-if="problem?.field === field.id" role="alert">
          {{ problem.text }}
        </em>
      </label>
      <p v-if="passwordError" class="problem" role="alert">
        {{ getErrorMessage(passwordError) }}
      </p>
      <footer>
        <button type="button" class="btn px-cut" @click="openStep('settings')">
          Back
        </button>
        <button class="btn is-main px-cut" :disabled="isChangingPassword">
          Change password
        </button>
      </footer>
    </form>

    <form
      v-else
      class="content scroll"
      @submit.prevent="deleteAccount({ password: form.current })"
    >
      <h2>Delete your account?</h2>
      <p>This permanently deletes:</p>
      <ul>
        <li>your email address, username and password</li>
        <li>your collection, decks and booster packs</li>
        <li>
          your gold, gems and crafting shards, including gems you paid for
        </li>
        <li>your friends, messages and challenges</li>
        <li>your settings and tutorial progress</li>
      </ul>
      <p>
        Your past games stay in your opponents’ match history, shown as played
        by a deleted player. This can’t be undone.
      </p>
      <label class="password">
        Enter your password to confirm
        <input
          v-model="form.current"
          class="field"
          type="password"
          autocomplete="current-password"
        />
      </label>
      <p v-if="deleteError" class="problem" role="alert">
        {{ getErrorMessage(deleteError) }}
      </p>
      <footer>
        <button type="button" class="btn px-cut" @click="openStep('settings')">
          Keep my account
        </button>
        <button
          class="btn is-danger px-cut"
          :disabled="!form.current || isDeleting"
        >
          Delete my account
        </button>
      </footer>
    </form>
  </Drawer>
</template>

<style scoped lang="postcss">
.content {
  min-height: 0;
  margin: 0.4rem;
  padding: 1.2rem 1.4rem 1.4rem;
  font-size: 1.15rem;
}
h2 {
  margin-bottom: 0.4rem;
  font-size: 2.2rem;
}
h3 {
  padding: 1.1rem 0 0.4rem;
  font:
    700 1.1rem/1.2 'Lato',
    sans-serif;
  color: var(--gold);
}
.volume,
.toggle {
  display: flex;
  align-items: center;
  gap: 1rem;
  min-height: 3rem;
}
.toggle {
  justify-content: space-between;
  cursor: pointer;
  &:hover {
    color: white;
  }
}
output {
  width: 2rem;
  text-align: right;
  font-weight: 900;
  font-variant-numeric: tabular-nums;
}

/* the same blocks as the pixel art, for the slider and the switches */
input[type='range'] {
  flex: 1;
  min-width: 0;
  height: 2rem;
  appearance: none;
  background: linear-gradient(
      90deg,
      var(--cyan) var(--filled),
      var(--sunk) var(--filled)
    )
    center / 100% 0.6rem no-repeat;
  cursor: pointer;
  &::-webkit-slider-thumb {
    appearance: none;
    width: 1rem;
    height: 1.9rem;
    background: var(--bone);
    box-shadow: 0 0 0 0.2rem var(--surface);
    transition: scale 0.3s var(--spring);
  }
  &::-moz-range-thumb {
    width: 1rem;
    height: 1.9rem;
    border: 0;
    border-radius: 0;
    background: var(--bone);
    box-shadow: 0 0 0 0.2rem var(--surface);
  }
  &:is(:hover, :active)::-webkit-slider-thumb {
    scale: 1.15;
  }
}
input[role='switch'] {
  flex: none;
  position: relative;
  width: 3.4rem;
  height: 1.7rem;
  appearance: none;
  background: var(--sunk);
  box-shadow: inset 0 0 0 0.12rem var(--line);
  cursor: pointer;
  transition: background 0.2s;
  &::before {
    content: '';
    position: absolute;
    top: 0.3rem;
    left: 0.3rem;
    width: 1.1rem;
    height: 1.1rem;
    background: var(--mute);
    transition:
      translate 0.45s var(--spring),
      background 0.2s;
  }
  &:checked {
    background: var(--cyan-deep);
    box-shadow: inset 0 0 0 0.12rem var(--cyan);
    &::before {
      translate: 1.7rem;
      background: var(--bone);
    }
  }
}

.scenes {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 1rem;
  margin-top: 0.3rem;
  button {
    display: grid;
    gap: 0.4rem;
    padding: 0;
    color: var(--soft);
    transition: color 0.2s;
    &:hover {
      color: white;
      img {
        filter: brightness(1.15);
      }
    }
    &[aria-pressed='true'] {
      font-weight: 700;
      color: white;
      span {
        background: var(--cyan);
      }
    }
  }
  /* the frame around the image */
  span {
    padding: 0.2rem;
    background: var(--line);
    transition: background 0.2s;
  }
  img {
    display: block;
    width: 100%;
    aspect-ratio: 16 / 9;
    transition: filter 0.2s;
  }
}

.account,
footer {
  display: flex;
  gap: 0.7rem;
  margin-top: 0.4rem;
}
.links {
  display: flex;
  justify-content: space-between;
  margin-top: 1.2rem;
}
.delete {
  padding: 0;
  color: #ff9aa3;
  text-decoration: underline;
  text-underline-offset: 0.25em;
  &:hover {
    color: white;
  }
}

.password {
  display: grid;
  gap: 0.35rem;
  margin-top: 1rem;
  font-weight: 700;
  color: var(--gold);
  input {
    font-weight: 400;
  }
  em {
    font-style: normal;
    font-weight: 400;
    color: #ff9aa3;
  }
}
ul {
  margin: 0.4rem 0 0.8rem;
  padding-left: 1.4rem;
  list-style: disc;
  color: var(--soft);
}
li::marker {
  color: var(--bronze);
}
.problem {
  margin-top: 0.6rem;
  color: #ff9aa3;
}
.old-ui {
  display: block;
  width: 100%;
  margin-top: 1.4rem;
  padding: 1rem 0 0;
  border-top: 0.06rem solid rgb(from var(--line) r g b / 0.5);
  color: var(--soft);
  &:hover {
    color: white;
  }
}
footer {
  justify-content: space-between;
  margin-top: 1.4rem;
}
</style>
