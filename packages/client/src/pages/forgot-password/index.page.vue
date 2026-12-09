<script setup lang="ts">
import ForgotPasswordForm from '@/auth/components/ForgotPasswordForm.vue';
import UnauthenticatedHeader from '@/UnauthenticatedHeader.vue';

definePage({
  name: 'ForgotPassword',
  path: '/forgot-password',
  meta: { publicOnly: true }
});
</script>

<template>
  <div class="forgot-password-page">
    <UnauthenticatedHeader />
    <ForgotPasswordForm class="form" />
  </div>
</template>

<style lang="postcss" scoped>
.forgot-password-page {
  height: 100dvh;
  display: grid;
  grid-template-rows: auto 1fr;
}
.form {
  place-self: center;
}
</style>
