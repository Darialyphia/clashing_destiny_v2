<script setup lang="ts">
import { useRegister } from '../composables/useRegister';
import {
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  USERNAME_MAX_LENGTH,
  USERNAME_MIN_LENGTH
} from '@game/api';
import { useForm } from 'vee-validate';
import { z } from 'zod';
import { toTypedSchema } from '@vee-validate/zod';
import AuthField from './AuthField.vue';
import AuthForm from './AuthForm.vue';

const { mutate: register, error, isLoading } = useRegister();
const route = useRoute();

const { handleSubmit, defineField, errors } = useForm({
  validationSchema: toTypedSchema(
    z.object({
      email: z
        .string({ required_error: 'Enter your email' })
        .email('Invalid email address'),
      password: z
        .string({ required_error: 'Choose a password' })
        .min(
          PASSWORD_MIN_LENGTH,
          `Password must be at least ${PASSWORD_MIN_LENGTH} characters long`
        )
        .max(
          PASSWORD_MAX_LENGTH,
          `Password must be at most ${PASSWORD_MAX_LENGTH} characters long`
        ),
      username: z
        .string({ required_error: 'Choose a username' })
        .min(
          USERNAME_MIN_LENGTH,
          `Username must be at least ${USERNAME_MIN_LENGTH} characters long`
        )
        .max(
          USERNAME_MAX_LENGTH,
          `Username must be at most ${USERNAME_MAX_LENGTH} characters long`
        )
    })
  )
});

const [email, emailProps] = defineField('email', {
  validateOnChange: false,
  validateOnInput: false,
  validateOnModelUpdate: false
});
const [username, usernameProps] = defineField('username', {
  validateOnChange: false,
  validateOnInput: false,
  validateOnModelUpdate: false
});
const [password, passwordProps] = defineField('password');

const onSubmit = handleSubmit(async values => {
  await register(values);
});
</script>

<template>
  <AuthForm
    title="Create your account"
    submit-text="Create my account"
    :is-loading="isLoading"
    :error="error"
    @submit="onSubmit()"
  >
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
      id="username"
      v-model="username"
      v-bind="usernameProps"
      label="Username"
      autocomplete="username"
      :error="errors.username"
    />
    <AuthField
      id="password"
      v-model="password"
      v-bind="passwordProps"
      label="Password"
      type="password"
      autocomplete="new-password"
      :error="errors.password"
    />
    <template #links>
      <p>
        Already have an account?
        <RouterLink
          :to="{ name: 'Login', query: { redirect: route.query.redirect } }"
          class="link"
        >
          Log in
        </RouterLink>
      </p>
      <p>
        Our
        <RouterLink :to="{ name: 'PrivacyPolicy' }" class="link">
          privacy policy
        </RouterLink>
        explains what we store and how to delete your account.
      </p>
    </template>
  </AuthForm>
</template>
