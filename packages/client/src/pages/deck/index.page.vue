<script setup lang="ts">
import ScreenStage from '@/client-v2/components/ScreenStage.vue';
import { provideUserSettings } from '@/shared/composables/useUserSettings';
import DeckSheet, { type DeckView } from './DeckSheet.vue';

// a deck to share: /deck?code=<deck code>, with &view=grouped to stack the copies of a card,
// or &view=list for the compact list. No account needed
definePage({
  name: 'SharedDeck'
});

provideUserSettings();

const route = useRoute();
const router = useRouter();

const readQuery = (key: string) => {
  const value = route.query[key];
  return (Array.isArray(value) ? value[0] : value) ?? '';
};
// a + of the code that is not escaped in the address is read as a space
const code = computed(() => readQuery('code').trim().replaceAll(' ', '+'));

const view = computed<DeckView>({
  get: () => {
    const value = readQuery('view');
    return value === 'grouped' || value === 'list' ? value : 'all';
  },
  set: value => {
    void router.replace({
      query: { ...route.query, view: value === 'all' ? undefined : value }
    });
  }
});
</script>

<template>
  <ScreenStage>
    <DeckSheet v-model:view="view" :code="code" />
  </ScreenStage>
</template>
