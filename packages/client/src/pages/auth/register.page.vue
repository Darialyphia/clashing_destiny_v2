<script setup lang="ts">
import RegisterForm from '@/auth/components/RegisterForm.vue';

definePage({
  name: 'Register',
  path: '/register',
  meta: { publicOnly: true }
});
</script>

<template>
  <RegisterForm />
</template>
