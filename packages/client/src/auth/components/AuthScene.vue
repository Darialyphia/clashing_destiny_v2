<script setup lang="ts">
import logo from '@/assets/big-logo.png';
import PixelSprite from '@/client-v2/components/PixelSprite.vue';
import ScenePetals from '@/client-v2/components/ScenePetals.vue';
import SceneWorld from '@/client-v2/components/SceneWorld.vue';
</script>

<template>
  <div class="scene">
    <SceneWorld>
      <div class="champion">
        <i class="aura" />
        <PixelSprite id="argeon-highmane" :size="5.5" />
      </div>
    </SceneWorld>
    <ScenePetals />
    <i class="vignette" />
    <RouterLink :to="{ name: 'Home' }" class="logo" data-in>
      <img :src="logo" alt="Duelyst Dominion" />
    </RouterLink>
  </div>
</template>

<style scoped lang="postcss">
.scene {
  /* closer than the home page, with the champion left of the panel */
  --zoom: 1.3;
  --origin: 100% 76%;
  --shade: 0;
  position: absolute;
  inset: 0;
  overflow: hidden;
  background: #474a8d;
  /* the panel takes half of a phone */
  .is-compact & {
    --zoom: 1.5;
  }
}
/* the same spot as on the home page */
.champion {
  position: absolute;
  left: 50%;
  bottom: 17.5%;
}
.aura {
  position: absolute;
  bottom: -1.6rem;
  width: 20rem;
  height: 5rem;
  translate: -50%;
  border-radius: 50%;
  background: radial-gradient(closest-side, #ffd36b, #0000);
  mix-blend-mode: screen;
  opacity: 0.5;
}
.vignette {
  position: absolute;
  inset: 0;
  background:
    linear-gradient(
      270deg,
      rgb(from var(--ink) r g b / 0.85),
      rgb(from var(--ink) r g b / 0) 55%
    ),
    linear-gradient(
      0deg,
      rgb(from var(--ink) r g b / 0.8),
      rgb(from var(--ink) r g b / 0) 18rem
    );
  pointer-events: none;
}
.logo {
  position: absolute;
  left: 35%;
  top: 7rem;
  /* twice its pixels at 1080p */
  width: 53.5rem;
  margin-left: -26.75rem;
  filter: drop-shadow(0 1rem 1.6rem #1a103a99);
  .is-compact & {
    left: 25.5%;
    top: 4rem;
    width: 44rem;
    margin-left: -22rem;
  }
  img {
    display: block;
    width: 100%;
    image-rendering: pixelated;
  }
}
</style>
