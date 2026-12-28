<script setup lang="ts">
import { toTypedSchema } from '@vee-validate/zod';
import { useForm } from 'vee-validate';
import { z } from 'zod';
import { useLogin } from '../composables/useLogin';
import AuthField from './AuthField.vue';
import AuthForm from './AuthForm.vue';

const { mutate: login, error, isLoading } = useLogin();
const route = useRoute();
const isPasswordReset = computed(() => route.query.reset === 'success');

const { handleSubmit, defineField, errors } = useForm({
  validationSchema: toTypedSchema(
    z.object({
      email: z
        .string({ required_error: 'Enter your email' })
        .email('Invalid email address'),
      password: z
        .string({ required_error: 'Enter your password' })
        .min(1, 'Enter your password')
    })
  )
});

const [email, emailProps] = defineField('email', {
  validateOnModelUpdate: false
});
const [password, passwordProps] = defineField('password');

const onSubmit = handleSubmit(async values => {
  await login(values);
});
</script>

<template>
  <AuthForm
    title="Log in"
    submit-text="Log in"
    :is-loading="isLoading"
    :error="error"
    @submit="onSubmit()"
  >
    <template v-if="isPasswordReset" #intro>
      Your password has been changed. Log in with your new password.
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
    <AuthField
      id="password"
      v-model="password"
      v-bind="passwordProps"
      label="Password"
      type="password"
      autocomplete="current-password"
      :error="errors.password"
    >
      <template #aside>
        <RouterLink :to="{ name: 'ForgotPassword' }" class="link">
          Forgot it?
        </RouterLink>
      </template>
    </AuthField>
    <template #links>
      <p>
        New here?
        <RouterLink
          :to="{ name: 'Register', query: { redirect: route.query.redirect } }"
          class="link"
        >
          Create an account
        </RouterLink>
      </p>
    </template>
  </AuthForm>
</template>
