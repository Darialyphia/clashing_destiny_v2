<script setup lang="ts">
import { toTypedSchema } from '@vee-validate/zod';
import { useForm } from 'vee-validate';
import { z } from 'zod';
import { useRequestPasswordReset } from '../composables/useRequestPasswordReset';
import AuthField from './AuthField.vue';
import AuthForm from './AuthForm.vue';

const isSent = ref(false);
const {
  mutate: requestReset,
  error,
  isLoading
} = useRequestPasswordReset(() => {
  isSent.value = true;
});

const { handleSubmit, defineField, errors } = useForm({
  validationSchema: toTypedSchema(
    z.object({
      email: z
        .string({ required_error: 'Enter your email' })
        .email('Invalid email address')
    })
  )
});

const [email, emailProps] = defineField('email', {
  validateOnModelUpdate: false
});

const onSubmit = handleSubmit(async values => {
  await requestReset(values);
});
</script>

<template>
  <AuthForm v-if="isSent" title="Check your emails">
    <template #intro>
      If an account uses this email, we’ve sent it a link to choose a new
      password. The link expires in 1 hour.
    </template>
    <template #links>
      <RouterLink :to="{ name: 'Login' }" class="link">
        Back to log in
      </RouterLink>
    </template>
  </AuthForm>

  <AuthForm
    v-else
    title="Forgot your password?"
    submit-text="Send me a link"
    :is-loading="isLoading"
    :error="error"
    @submit="onSubmit()"
  >
    <template #intro>
      Enter your account’s email and we’ll send you a link to choose a new
      password.
    </template>
    <AuthField
      id="email"
      v-model="email"
      v-bind="emailProps"
      label="Email"
      type="email"
      autocomplete="email"
      :error="errors.email"
    />
    <template #links>
      <RouterLink :to="{ name: 'Login' }" class="link">
        Back to log in
      </RouterLink>
    </template>
  </AuthForm>
</template>
