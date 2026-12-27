<script setup lang="ts">
import ForgotPasswordForm from '@/auth/components/ForgotPasswordForm.vue';

definePage({
  name: 'ForgotPassword',
  path: '/forgot-password',
  meta: { publicOnly: true }
});
</script>

<template>
  <ForgotPasswordForm />
</template>
