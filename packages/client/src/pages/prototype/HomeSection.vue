<script setup lang="ts">
import { CARDS_DICTIONARY } from '@game/engine/src/card/sets';
import { assets } from '@/assets';
import BlueprintCard from '@/card/components/BlueprintCard.vue';
import CardChanges from './CardChanges.vue';
import { CURRENT_MISSION, MISSIONS, NEW_CARDS } from './prototypeData';
import { usePrototype } from './usePrototype';

const { scale, goTo, collectionFilter, packs } = usePrototype();

const fan = NEW_CARDS.slice(0, 3).map(id => CARDS_DICTIONARY[id]);
const mission = MISSIONS[CURRENT_MISSION];

const showNewCards = () => {
  collectionFilter.value = 'new';
  goTo('collection');
};
</script>

<template>
  <main class="home">
    <button class="tile news" data-in="left" @click="showNewCards">
      <i class="px-frame px-cut" />
      <span class="fan" :style="{ '--pixel-scale': 1.35 * scale }">
        <span v-for="card in fan" :key="card.id" class="fan-card">
          <BlueprintCard :blueprint="card" :is-tilt-enabled="false" />
        </span>
      </span>
      <span class="text">
        <strong>{{ NEW_CARDS.length }} new cards</strong>
        <span>Skywing, Lodestar and more join the Core set</span>
      </span>
    </button>

    <RouterLink
      :to="{ name: 'PackPlayground' }"
      class="tile packs"
      data-in="left"
      style="--i: 1"
    >
      <i class="px-frame px-cut" />
      <span class="pack-stack">
        <img
          v-for="n in 3"
          :key="n"
          :src="assets['ui/packs/core'].path"
          alt=""
        />
      </span>
      <span class="text">
        <strong>{{ packs }} packs</strong>
        <span>Ready to open</span>
      </span>
    </RouterLink>

    <button
      class="tile mission"
      data-in="left"
      style="--i: 2"
      @click="goTo('learn')"
    >
      <i class="px-frame px-cut" />
      <i
        class="px-cut mission-art"
        :style="{ backgroundImage: assets['backgrounds/ranked'].css }"
      />
      <span class="text">
        <strong>{{ mission.name }}</strong>
        <span>Mission {{ CURRENT_MISSION + 1 }} of {{ MISSIONS.length }}</span>
      </span>
    </button>

    <CardChanges />
  </main>
</template>

<style scoped lang="postcss">
.home {
  /* the middle of the screen belongs to the champion, which must stay clickable */
  pointer-events: none;
  > * {
    pointer-events: auto;
  }
}

.tile {
  position: absolute;
  isolation: isolate;
  color: inherit;
  text-decoration: none;
  filter: drop-shadow(0 1rem 1.2rem rgb(from var(--ink) r g b / 0.5));
  transition:
    scale 0.5s var(--spring),
    filter 0.25s;
  --frame-line: linear-gradient(#f0d29a99, #a9794b99);
  &:hover {
    --frame-line: linear-gradient(#fff3d1, var(--gold));
    scale: 1.03;
    filter: drop-shadow(0 0 1.4rem #f0d29a73);
  }
  &:active {
    scale: 0.98;
  }
}
.text {
  position: absolute;
  inset: auto 1.6rem 1.35rem;
  strong {
    display: block;
    font: 700 2.1rem/1.05 var(--display);
  }
  > span {
    font-size: 1.1rem;
    color: var(--soft);
  }
}

.news {
  left: 3rem;
  top: 15.5rem;
  width: 31rem;
  height: 20rem;
  .text strong {
    font-size: 2.7rem;
  }
}
.fan {
  position: absolute;
  left: 50%;
  bottom: 6.5rem;
  width: 0;
  height: 0;
}
/* the cards stick out of the panel, and spread when it is hovered */
.fan-card {
  position: absolute;
  bottom: 0;
  left: 0;
  transform-origin: 50% 130%;
  translate: -50%;
  transition: transform 0.6s var(--spring);
  pointer-events: none;
  &:nth-child(1) {
    transform: translate(-6.6rem, 0.8rem) rotate(-8deg);
  }
  &:nth-child(2) {
    z-index: 1;
    transform: translateY(-1rem);
  }
  &:nth-child(3) {
    transform: translate(6.6rem, 0.8rem) rotate(8deg);
  }
  .news:hover &:nth-child(1) {
    transform: translate(-8.4rem, -0.4rem) rotate(-13deg);
  }
  .news:hover &:nth-child(2) {
    transform: translateY(-3.2rem) scale(1.06);
  }
  .news:hover &:nth-child(3) {
    transform: translate(8.4rem, -0.4rem) rotate(13deg);
  }
}

.packs,
.mission {
  top: 41.5rem;
  width: 15rem;
  height: 14rem;
}
.packs {
  left: 3rem;
}
.mission {
  left: 19rem;
}

.pack-stack {
  position: absolute;
  left: 50%;
  top: -3.6rem;
  img {
    position: absolute;
    max-width: none;
    width: 11rem;
    margin-left: -5.5rem;
    transform-origin: 50% 90%;
    transition: transform 0.6s var(--spring);
    &:nth-child(1) {
      transform: rotate(-9deg);
      filter: brightness(0.6);
    }
    &:nth-child(2) {
      transform: rotate(9deg);
      filter: brightness(0.75);
    }
  }
  .packs:hover & img {
    &:nth-child(1) {
      transform: translateX(-1.6rem) rotate(-18deg);
    }
    &:nth-child(2) {
      transform: translateX(1.6rem) rotate(18deg);
    }
    &:nth-child(3) {
      transform: translateY(-1.2rem) scale(1.08);
    }
  }
}

.mission-art {
  position: absolute;
  inset: 0.16rem;
  z-index: -1;
  background-size: auto 125%;
  background-position: 65% 30%;
  &::after {
    content: '';
    position: absolute;
    inset: 0;
    background: linear-gradient(
      rgb(from var(--ink) r g b / 0) 30%,
      rgb(from var(--ink) r g b / 0.95) 75%
    );
  }
}

.is-compact {
  .news {
    top: 10.5rem;
    height: 17.5rem;
  }
  .packs,
  .mission {
    top: 32.5rem;
    height: 13.25rem;
  }
}
</style>
