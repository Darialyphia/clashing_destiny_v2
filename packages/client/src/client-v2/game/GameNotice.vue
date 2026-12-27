<script setup lang="ts">
import ScreenStage from '../components/ScreenStage.vue';

/** Instead of a game, when there is none to show. */
const { title } = defineProps<{ title: string }>();
</script>

<template>
  <ScreenStage>
    <main class="notice">
      <section data-in>
        <h1>{{ title }}</h1>
        <p v-if="$slots.default"><slot /></p>
        <RouterLink
          class="btn is-main px-cut"
          :to="{ name: 'ClientV2Home' }"
          replace
        >
          Back to home
        </RouterLink>
      </section>
    </main>
  </ScreenStage>
</template>

<style scoped lang="postcss">
.notice {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  background:
    linear-gradient(rgb(from var(--ink) r g b / 0.7) 0 100%),
    url('@/assets/backgrounds/lobbies.jpg') center / cover;
}
section {
  display: grid;
  justify-items: center;
  gap: 1.4rem;
  max-width: 48rem;
  text-align: center;
  font-size: 1.4rem;
}
h1 {
  font-size: 4rem;
}
p {
  margin: 0;
  text-wrap: balance;
}
</style>
