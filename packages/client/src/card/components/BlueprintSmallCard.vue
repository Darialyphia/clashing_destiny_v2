<script setup lang="ts">
import type { CardBlueprint } from '@game/engine/src/card/card-blueprint';
import { getFoilEffect } from '@game/engine/src/card/foil-effects';
import SmallCard from './SmallCard.vue';
import { sprites } from '@/assets';

const {
  blueprint,
  foilEffectId = null,
  foilOverrides = {},
  cardSkinId = 'default'
} = defineProps<{
  blueprint: CardBlueprint;
  // the foil effect it uses instead of its default one
  foilEffectId?: string | null;
  foilOverrides?: Partial<CardBlueprint['art'][string]['foil']>;
  cardSkinId?: string;
}>();

const foil = computed(() => ({
  ...(foilEffectId
    ? getFoilEffect(foilEffectId).options
    : blueprint.art.default.foil),
  ...foilOverrides
}));

const sprite = computed(() => {
  return sprites[`cards/${blueprint.art.default.sprite}`];
});

const card = useTemplateRef('card');
defineExpose({
  /** makes the foil flare up, as when the card attacks */
  surge: () => card.value?.surge()
});
</script>

<template>
  <SmallCard
    ref="card"
    :card="{
      id: blueprint.id,
      art: {
        foil,
        bg: `cards/${blueprint.art.default.bg}`,
        main: `cards/${blueprint.art.default.main}`,
        sprite: `cards/${blueprint.art.default.sprite}`,
        isFullArt: blueprint.art.default.isFullArt
      },
      kind: blueprint.kind,
      atk: (blueprint as any).atk,
      commandment: (blueprint as any).commandment,
      hp: (blueprint as any).maxHp,
      durability: (blueprint as any).durability,
      manaCost: (blueprint as any).manaCost
    }"
    :sprite
    :card-skin-id="cardSkinId"
  />
</template>

<style scoped lang="postcss"></style>
