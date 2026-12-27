<script setup lang="ts">
import { assets } from '@/assets';
import { onKeyStroke } from '@vueuse/core';
import PixelSprite from '@/client-v2/components/PixelSprite.vue';
import { usePlay } from '@/client-v2/composables/usePlay';
import { centerOf, useStage } from '@/client-v2/composables/useStage';
import { MODES, type Mode } from '@/client-v2/play-modes';

definePage({
  name: 'ClientV2Modes',
  meta: {
    requiresAuth: true
  }
});

const { modeId } = usePlay();
const { fx, playSound } = useStage();
const router = useRouter();
onKeyStroke('Escape', () => {
  router.push({ name: 'ClientV2Home' });
});

const select = (mode: Mode, event: MouseEvent) => {
  if (modeId.value === mode.id) return;
  modeId.value = mode.id;
  playSound('valid-drop');
  fx.value.burst({
    ...centerOf(event.currentTarget as Element),
    colors: ['#ffffff', ...mode.colors],
    count: 24
  });
};
</script>

<template>
  <main class="mode-picker">
    <ul>
      <li
        v-for="(mode, index) in MODES"
        :key="mode.id"
        data-in
        :style="{ '--i': index, '--play': mode.colors[0] }"
        :class="{ 'is-selected': modeId === mode.id }"
      >
        <button
          :aria-pressed="modeId === mode.id"
          @click="select(mode, $event)"
        >
          <span class="art">
            <i
              :style="{
                backgroundImage: assets[mode.background].css,
                backgroundPosition: `${mode.focus} 50%`
              }"
            />
          </span>
          <span class="content">
            <span class="duel">
              <PixelSprite :id="mode.left" :size="3" class="left" />
              <PixelSprite
                :id="mode.right"
                :size="3"
                is-flipped
                class="right"
              />
            </span>
            <strong>{{ mode.name }}</strong>
            <span class="description">
              <span>{{ mode.description }}</span>
            </span>
          </span>
          <i class="frame" />
        </button>
      </li>
    </ul>
    <h1 data-in="left">How do you want to play?</h1>
  </main>
</template>

<style scoped lang="postcss">
.mode-picker {
  padding: 7.5rem 5.5rem 0 5.5rem;
}

.mode-picker h1 {
  position: absolute;
  left: 3rem;
  bottom: 5rem;
  max-inline-size: 24rem;
  font-size: 3.4rem;
}

ul {
  display: flex;
  gap: 0.7rem;
  height: calc(100dvh - 7.5rem - 21.75rem);
  padding: 0;
  list-style: none;
}
li {
  flex: 1 1 0;
  min-width: 0;
  transition: flex-grow 0.55s cubic-bezier(0.2, 1.15, 0.3, 1);
  &.is-selected {
    flex-grow: 1.55;
  }
  &:hover {
    flex-grow: 2;
  }
}

button {
  position: relative;
  width: 100%;
  height: 100%;
  transform: skewX(-7deg);
  overflow: hidden;
  background: var(--ink);
  box-shadow: 0 1rem 2.5rem rgb(from var(--ink) r g b / 0.6);
  transition: box-shadow 0.25s;
  .is-selected & {
    box-shadow: 0 0 2.4rem rgb(from var(--play) r g b / 0.5);
  }
}
/* over the art, which would hide a border of the button */
.frame {
  position: absolute;
  inset: 0;
  border: 0.16rem solid #f0d29a66;
  transition: border-color 0.25s;
  li:hover & {
    border-color: var(--gold);
  }
  .is-selected & {
    border: 0.25rem solid var(--play);
  }
}
.art {
  position: absolute;
  inset: 0 -5rem;
  transform: skewX(7deg);
  z-index: -1;
  > i {
    position: absolute;
    inset: 0;
    background-size: cover;
    /* some of the images have black edges */
    scale: 1.1;
    filter: brightness(0.55) saturate(0.75);
    transition:
      filter 0.4s,
      scale 1.2s var(--ease-out-4);
    li:is(:hover, .is-selected) & {
      filter: none;
    }
    li:hover & {
      scale: 1.18;
    }
  }
  &::after {
    content: '';
    position: absolute;
    inset: 0;
    background: linear-gradient(
      rgb(from var(--ink) r g b / 0.2),
      rgb(from var(--ink) r g b / 0) 40%,
      rgb(from var(--ink) r g b / 0.9) 82%
    );
  }
}

.content {
  position: absolute;
  inset: 0;
  transform: skewX(7deg);
  display: flex;
  flex-direction: column;
  justify-content: flex-end;
  align-items: center;
  padding: 0 2.6rem 2rem 1.2rem;
  text-align: center;
  strong {
    font: 700 2.5rem/1 var(--display);
    white-space: nowrap;
    text-shadow: 0 0.15rem 0.6rem var(--ink);
  }
}
.duel {
  position: relative;
  width: 100%;
  margin-bottom: 1.4rem;
  > * {
    bottom: 0;
    transition: left 0.55s cubic-bezier(0.2, 1.15, 0.3, 1);
  }
  .left {
    left: 20%;
  }
  .right {
    left: 80%;
  }
  li:is(:hover, .is-selected) & .left {
    left: 28%;
  }
  li:is(:hover, .is-selected) & .right {
    left: 72%;
  }
}
/* opens with the panel, on one line height so that nothing jumps */
.description {
  display: grid;
  grid-template-rows: 0fr;
  opacity: 0;
  font-size: 1.15rem;
  color: var(--soft);
  transition:
    grid-template-rows 0.4s var(--ease-out-3),
    opacity 0.25s;
  > span {
    overflow: hidden;
    width: 19rem;
    text-wrap: balance;
    &::before {
      content: '';
      display: block;
      height: 0.7rem;
    }
  }
  li:is(:hover, .is-selected) & {
    grid-template-rows: 1fr;
    opacity: 1;
  }
}
</style>
