<script setup lang="ts">
import FancyButton from '@/ui/components/FancyButton.vue';
import UiTextInput from '@/ui/components/UiTextInput.vue';
import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from '@game/api';
import { toTypedSchema } from '@vee-validate/zod';
import { useForm } from 'vee-validate';
import { z } from 'zod';
import { getErrorMessage } from '@/utils/formatters';
import { useResetPassword } from '../composables/useResetPassword';

const props = defineProps<{ token: string }>();

const router = useRouter();
const {
  mutate: resetPassword,
  error,
  isLoading
} = useResetPassword(() => {
  router.push({ name: 'Login', query: { reset: 'success' } });
});

const { handleSubmit, defineField, errors } = useForm({
  validationSchema: toTypedSchema(
    z
      .object({
        password: z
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
      .refine(values => values.password === values.confirmation, {
        message: "Passwords don't match",
        path: ['confirmation']
      })
  )
});

const [password, passwordProps] = defineField('password');
const [confirmation, confirmationProps] = defineField('confirmation');

const onSubmit = handleSubmit(async values => {
  await resetPassword({ token: props.token, password: values.password });
});
</script>

<template>
  <form class="surface p-7" @submit.prevent="onSubmit">
    <h2 class="text-xl font-bold">Choose a new password</h2>

    <div class="form-control">
      <label for="password" class="mb-1 font-medium">New password</label>
      <UiTextInput
        id="password"
        v-model="password"
        v-bind="passwordProps"
        type="password"
      />
      <p v-if="errors.password" class="text-red-500 mt-1">
        {{ errors.password }}
      </p>
    </div>
    <div class="form-control">
      <label for="confirmation" class="mb-1 font-medium">
        Confirm new password
      </label>
      <UiTextInput
        id="confirmation"
        v-model="confirmation"
        v-bind="confirmationProps"
        type="password"
      />
      <p v-if="errors.confirmation" class="text-red-500 mt-1">
        {{ errors.confirmation }}
      </p>
    </div>
    <div class="flex justify-end">
      <FancyButton
        type="submit"
        :disabled="isLoading"
        :text="isLoading ? 'Loading...' : 'Save password'"
      />
    </div>
    <p v-if="error" class="text-red-500 mt-2">
      {{ getErrorMessage(error) }}
      <RouterLink
        :to="{ name: 'ForgotPassword' }"
        class="underline color-blue-4"
      >
        Get a new link
      </RouterLink>
    </p>
  </form>
</template>

<style scoped lang="postcss">
form {
  width: var(--size-sm);
}
h2 {
  font-family: 'Cinzel Decorative', serif;
  font-weight: var(--font-weight-7);
  text-align: center;
}

.form-control {
  margin-block-end: var(--size-4);
}
</style>
