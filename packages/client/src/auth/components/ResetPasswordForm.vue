<script setup lang="ts">
import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from '@game/api';
import { toTypedSchema } from '@vee-validate/zod';
import { useForm } from 'vee-validate';
import { z } from 'zod';
import { useResetPassword } from '../composables/useResetPassword';
import AuthField from './AuthField.vue';
import AuthForm from './AuthForm.vue';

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
        message: 'Passwords don’t match',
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
  <AuthForm
    title="Choose a new password"
    submit-text="Save my password"
    :is-loading="isLoading"
    :error="error"
    @submit="onSubmit()"
  >
    <AuthField
      id="password"
      v-model="password"
      v-bind="passwordProps"
      label="New password"
      type="password"
      autocomplete="new-password"
      :error="errors.password"
    />
    <AuthField
      id="confirmation"
      v-model="confirmation"
      v-bind="confirmationProps"
      label="Confirm new password"
      type="password"
      autocomplete="new-password"
      :error="errors.confirmation"
    />
    <template #solution>
      <RouterLink :to="{ name: 'ForgotPassword' }" class="link">
        Get a new link
      </RouterLink>
    </template>
  </AuthForm>
</template>
