<script setup lang="ts">
import AuthForm from '@/auth/components/AuthForm.vue';
import ResetPasswordForm from '@/auth/components/ResetPasswordForm.vue';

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
  <ResetPasswordForm v-if="token" :token="token" />
  <AuthForm v-else title="This link is incomplete">
    <template #intro>
      Open the link from your email again, or ask for a new one.
    </template>
    <template #links>
      <RouterLink :to="{ name: 'ForgotPassword' }" class="link">
        Get a new link
      </RouterLink>
    </template>
  </AuthForm>
</template>
