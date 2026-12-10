<script setup lang="ts">
import FancyButton from '@/ui/components/FancyButton.vue';
import UiTextInput from '@/ui/components/UiTextInput.vue';
import { getErrorMessage } from '@/utils/formatters';
import { useDeleteAccount } from '../composables/useDeleteAccount';

const emit = defineEmits<{ cancel: [] }>();

const router = useRouter();
const password = ref('');

const {
  mutate: deleteAccount,
  error,
  isLoading
} = useDeleteAccount(() => {
  router.push({ name: 'Home' });
});

const onSubmit = async () => {
  await deleteAccount({ password: password.value });
};
</script>

<template>
  <form @submit.prevent="onSubmit">
    <p>This permanently deletes:</p>
    <ul>
      <li>your email address, username and password</li>
      <li>your collection, decks and booster packs</li>
      <li>your gold, gems and crafting shards, including gems you paid for</li>
      <li>your friends, messages and challenges</li>
      <li>your settings and tutorial progress</li>
    </ul>
    <p>
      Your past games stay in your opponents' match history, shown as played by
      a deleted player. This can't be undone.
    </p>

    <div class="form-control">
      <label for="delete-account-password">
        Enter your password to confirm
      </label>
      <UiTextInput
        id="delete-account-password"
        v-model="password"
        type="password"
        autocomplete="current-password"
      />
    </div>
    <p v-if="error" class="field-error">{{ getErrorMessage(error) }}</p>

    <div class="actions">
      <FancyButton size="sm" text="Cancel" @click="emit('cancel')" />
      <FancyButton
        type="submit"
        size="sm"
        variant="error"
        :disabled="isLoading || !password"
        :text="isLoading ? 'Deleting...' : 'Delete my account'"
      />
    </div>
  </form>
</template>

<style scoped lang="postcss">
form {
  display: flex;
  flex-direction: column;
  gap: var(--size-3);
}

ul {
  list-style: disc;
  padding-inline-start: var(--size-5);
}

.form-control {
  display: flex;
  flex-direction: column;
  gap: var(--size-1);
}

.field-error {
  color: var(--red-5);
}

.actions {
  display: flex;
  justify-content: flex-end;
  gap: var(--size-3);
}
</style>
