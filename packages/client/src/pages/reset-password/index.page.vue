<script setup lang="ts">
import ResetPasswordForm from '@/auth/components/ResetPasswordForm.vue';
import UnauthenticatedHeader from '@/UnauthenticatedHeader.vue';

// not publicOnly: the emailed link must work on a device that is still signed in
definePage({
  name: 'ResetPassword',
  path: '/reset-password'
});

const route = useRoute();
const token = computed(() =>
  typeof route.query.token === 'string' ? route.query.token : ''
);
</script>

<template>
  <div class="reset-password-page">
    <UnauthenticatedHeader />
    <ResetPasswordForm v-if="token" :token="token" class="form" />
    <div v-else class="surface p-7 form">
      <p class="mb-4">This reset link is incomplete.</p>
      <RouterLink
        :to="{ name: 'ForgotPassword' }"
        class="underline color-blue-4"
      >
        Get a new link
      </RouterLink>
    </div>
  </div>
</template>

<style lang="postcss" scoped>
.reset-password-page {
  height: 100dvh;
  display: grid;
  grid-template-rows: auto 1fr;
}
.form {
  place-self: center;
}
</style>
