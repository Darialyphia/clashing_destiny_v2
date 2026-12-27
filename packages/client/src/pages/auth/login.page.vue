<script setup lang="ts">
import LoginForm from '@/auth/components/LoginForm.vue';

definePage({
  name: 'Login',
  path: '/login',
  meta: { publicOnly: true }
});
</script>

<template>
  <LoginForm />
</template>
