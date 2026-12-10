<script setup lang="ts">
import FancyButton from '@/ui/components/FancyButton.vue';
import UiTextInput from '@/ui/components/UiTextInput.vue';
import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from '@game/api';
import { toTypedSchema } from '@vee-validate/zod';
import { useForm } from 'vee-validate';
import { z } from 'zod';
import { getErrorMessage } from '@/utils/formatters';
import { useChangePassword } from '../composables/useChangePassword';

const isChanged = ref(false);

const { handleSubmit, defineField, errors, resetForm } = useForm({
  validationSchema: toTypedSchema(
    z
      .object({
        currentPassword: z.string().min(1, 'Enter your current password'),
        newPassword: z
          .string()
          .min(
            PASSWORD_MIN_LENGTH,
            `Password must be at least ${PASSWORD_MIN_LENGTH} characters long`
          )
          .max(
            PASSWORD_MAX_LENGTH,
            `Password must be at most ${PASSWORD_MAX_LENGTH} characters long`
          ),
        confirmation: z.string()
      })
      .refine(values => values.newPassword === values.confirmation, {
        message: "Passwords don't match",
        path: ['confirmation']
      })
  )
});

const {
  mutate: changePassword,
  error,
  isLoading
} = useChangePassword(() => {
  isChanged.value = true;
  resetForm();
});

const [currentPassword, currentPasswordProps] = defineField('currentPassword');
const [newPassword, newPasswordProps] = defineField('newPassword');
const [confirmation, confirmationProps] = defineField('confirmation');

const onSubmit = handleSubmit(async values => {
  isChanged.value = false;
  await changePassword({
    currentPassword: values.currentPassword,
    newPassword: values.newPassword
  });
});
</script>

<template>
  <form @submit.prevent="onSubmit">
    <div class="form-control">
      <label for="current-password">Current password</label>
      <UiTextInput
        id="current-password"
        v-model="currentPassword"
        v-bind="currentPasswordProps"
        type="password"
        autocomplete="current-password"
      />
      <p v-if="errors.currentPassword" class="field-error">
        {{ errors.currentPassword }}
      </p>
    </div>
    <div class="form-control">
      <label for="new-password">New password</label>
      <UiTextInput
        id="new-password"
        v-model="newPassword"
        v-bind="newPasswordProps"
        type="password"
        autocomplete="new-password"
      />
      <p v-if="errors.newPassword" class="field-error">
        {{ errors.newPassword }}
      </p>
    </div>
    <div class="form-control">
      <label for="new-password-confirmation">Confirm new password</label>
      <UiTextInput
        id="new-password-confirmation"
        v-model="confirmation"
        v-bind="confirmationProps"
        type="password"
        autocomplete="new-password"
      />
      <p v-if="errors.confirmation" class="field-error">
        {{ errors.confirmation }}
      </p>
    </div>
    <p v-if="isChanged" class="success">
      Password changed. Your other devices have been signed out.
    </p>
    <p v-else-if="error" class="field-error">{{ getErrorMessage(error) }}</p>
    <div class="actions">
      <FancyButton
        type="submit"
        size="sm"
        :disabled="isLoading"
        :text="isLoading ? 'Loading...' : 'Change password'"
      />
    </div>
  </form>
</template>

<style scoped lang="postcss">
.form-control {
  display: flex;
  flex-direction: column;
  gap: var(--size-1);
  margin-block-end: var(--size-3);
}

.field-error {
  color: var(--red-5);
}

.success {
  color: var(--green-4);
}

.actions {
  display: flex;
  justify-content: flex-end;
  margin-block-start: var(--size-2);
}
</style>
