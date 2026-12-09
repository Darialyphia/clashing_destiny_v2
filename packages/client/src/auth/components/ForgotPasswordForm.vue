<script setup lang="ts">
import FancyButton from '@/ui/components/FancyButton.vue';
import UiTextInput from '@/ui/components/UiTextInput.vue';
import { toTypedSchema } from '@vee-validate/zod';
import { useForm } from 'vee-validate';
import { z } from 'zod';
import { getErrorMessage } from '@/utils/formatters';
import { useRequestPasswordReset } from '../composables/useRequestPasswordReset';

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
      email: z.string().email('Invalid email address')
    })
  )
});

const [email, emailProps] = defineField('email');

const onSubmit = handleSubmit(async values => {
  await requestReset(values);
});
</script>

<template>
  <form class="surface p-7" @submit.prevent="onSubmit">
    <h2 class="text-xl font-bold">Forgot password</h2>

    <template v-if="isSent">
      <p class="mb-4">
        If an account uses this email, we've sent it a link to choose a new
        password. The link expires in 1 hour.
      </p>
      <RouterLink :to="{ name: 'Login' }" class="underline color-blue-4">
        Back to login
      </RouterLink>
    </template>

    <template v-else>
      <p class="mb-4">
        Enter your account's email and we'll send you a link to choose a new
        password.
      </p>
      <div class="form-control">
        <label for="email" class="mb-1 font-medium">Email</label>
        <UiTextInput id="email" v-model="email" v-bind="emailProps" />
        <p v-if="errors.email" class="text-red-500 mt-1">{{ errors.email }}</p>
      </div>
      <div class="flex items-center justify-between">
        <RouterLink :to="{ name: 'Login' }" class="underline color-blue-4">
          Back to login
        </RouterLink>
        <FancyButton
          type="submit"
          :disabled="isLoading"
          :text="isLoading ? 'Loading...' : 'Send link'"
        />
      </div>
      <p v-if="error" class="text-red-500 mt-2">{{ getErrorMessage(error) }}</p>
    </template>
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
