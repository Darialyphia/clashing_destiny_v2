<script setup lang="ts">
import { DESIGN_SPRITE_IDS, spriteName } from '@/contest/card-design';
import SpriteTile from './SpriteTile.vue';

const spriteId = defineModel<string>({ required: true });

const search = ref('');
const shownIds = computed(() => {
  const words = search.value.toLowerCase().split(/\s+/);
  return DESIGN_SPRITE_IDS.filter(id =>
    words.every(word => spriteName(id).toLowerCase().includes(word))
  );
});

// the one of a card that was already made can be far down
const list = useTemplateRef('list');
onMounted(() => {
  const picked = list.value!.querySelector<HTMLElement>(
    '[aria-pressed="true"]'
  );
  if (picked) list.value!.scrollTop = picked.offsetTop - list.value!.offsetTop;
});
</script>

<template>
  <section class="sprite-picker" aria-labelledby="sprites-title">
    <header>
      <h2 id="sprites-title">Sprite</h2>
      <input
        v-model="search"
        class="field"
        type="search"
        placeholder="Search a sprite"
        aria-label="Search a sprite"
      />
    </header>
    <div ref="list" class="list scroll">
      <SpriteTile
        v-for="id in shownIds"
        :key="id"
        :sprite-id="id"
        :aria-pressed="id === spriteId"
        @click="spriteId = id"
      />
      <p v-if="!shownIds.length">No sprite has this name.</p>
    </div>
  </section>
</template>

<style scoped lang="postcss">
.sprite-picker {
  display: flex;
  flex-direction: column;
  min-height: 0;
}
header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 0.4rem;
}
h2 {
  font:
    700 1.1rem/1.35 'Lato',
    sans-serif;
  color: var(--gold);
}
.field {
  width: 16rem;
  font-size: 1.05rem;
}
.list {
  flex: 1;
  min-height: 0;
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(6rem, 1fr));
  align-content: start;
  gap: 0.35rem;
  p {
    grid-column: 1 / -1;
    padding: 2rem;
    text-align: center;
    color: var(--soft);
  }
}
</style>
