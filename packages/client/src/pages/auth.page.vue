<script setup lang="ts">
import AuthScene from '@/auth/components/AuthScene.vue';
import ScreenStage from '@/client-v2/components/ScreenStage.vue';
import { provideUserSettings } from '@/shared/composables/useUserSettings';

// the pages to sign in: only their panel changes from one to the next. They keep their own addresses
definePage({
  name: 'Auth',
  redirect: { name: 'Login' }
});

provideUserSettings();
</script>

<template>
  <ScreenStage>
    <AuthScene />
    <main class="scroll">
      <RouterView v-slot="{ Component, route }">
        <Transition name="section" mode="out-in">
          <!-- some pages change their root element: the transition needs one that stays -->
          <div :key="route.path" class="panel">
            <component :is="Component" />
          </div>
        </Transition>
      </RouterView>
    </main>
  </ScreenStage>
</template>

<style scoped lang="postcss">
main {
  position: absolute;
  inset: 0;
  display: flex;
  overflow-x: hidden;
}
/* these margins, unlike an alignment, keep the top of a panel that is too tall within reach */
.panel {
  margin: auto 7rem auto auto;
  padding-block: 1.5rem;
  .is-compact & {
    margin-right: 4rem;
  }
}
</style>
