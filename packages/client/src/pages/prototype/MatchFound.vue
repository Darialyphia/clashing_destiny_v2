<script setup lang="ts">
import { CARDS_DICTIONARY } from '@game/engine/src/card/sets';
import type { MinionBlueprint } from '@game/engine/src/card/card-blueprint';
import PixelSprite from './PixelSprite.vue';
import { PLAYER } from './prototypeData';
import { centerOf, usePrototype } from './usePrototype';

const {
  deck: myDeck,
  collection,
  mode,
  duel,
  cancelSearch,
  fx,
  shake,
  playSound
} = usePrototype();

// in the sandbox you are your own opponent
const isMirror = !duel.value && mode.value.id === 'sandbox';
const others = collection.decks.value.filter(
  other => other.id !== myDeck.value.id
);
const pickOther = () =>
  others.splice(Math.floor(Math.random() * others.length), 1)[0] ??
  myDeck.value;
// the left deck is the player's, unless they only watch
const watchedDeck = duel.value?.isWatched ? pickOther() : null;
const deck = computed(() => watchedDeck ?? myDeck.value);
const rival = isMirror ? myDeck.value : pickOther();
const rivalName =
  duel.value?.right ??
  {
    matchmaking: 'Mirelle',
    solo: 'AI opponent',
    sandbox: 'Also you',
    watch: 'AI two',
    lobby: 'Mirelle'
  }[mode.value.id];
const playerName =
  duel.value?.left ?? (mode.value.id === 'watch' ? 'AI one' : PLAYER.name);

const nameOf = (id: string) => CARDS_DICTIONARY[id].name;
const soundsOf = (id: string) =>
  (CARDS_DICTIONARY[id] as MinionBlueprint).sounds;

// they run in, strike together, and the blow stamps the VS
const step = ref<'running' | 'striking' | 'ready'>('running');
const left = useTemplateRef<InstanceType<typeof PixelSprite>>('left');
const right = useTemplateRef<InstanceType<typeof PixelSprite>>('right');
const middle = useTemplateRef('middle');
const enter = useTemplateRef('enter');
const RUN_MS = 850;

let timeout: ReturnType<typeof setTimeout>;
onMounted(() => {
  playSound('sfx_ui_yourturn');
  timeout = setTimeout(async () => {
    step.value = 'striking';
    const swing = soundsOf(deck.value.coverId)?.attack;
    if (swing) playSound(swing);
    void right.value?.play('attack');
    await left.value?.play('attack', () => {
      step.value = 'ready';
      const impact = soundsOf(rival.coverId)?.dealDamage;
      if (impact) playSound(impact);
      playSound('sfx_ui_explosion');
      shake(2.4);
      fx.value.burst({
        ...centerOf(middle.value!),
        colors: ['#ffffff', deck.value.accent, rival.accent],
        count: 160,
        power: 2.6,
        lift: 0.15
      });
      void nextTick(() => enter.value?.focus({ preventScroll: true }));
    });
  }, RUN_MS);
});
onBeforeUnmount(() => clearTimeout(timeout));

const enterBattle = () => window.location.assign('/missions/basics');
</script>

<template>
  <div
    class="match-found"
    :class="`is-${step}`"
    role="dialog"
    aria-modal="true"
    aria-label="Match found"
    :style="{ '--left': deck.accent, '--right': rival.accent }"
  >
    <i class="side left-side" />
    <i class="side right-side" />
    <i class="lines" />

    <div class="fighter left-fighter">
      <PixelSprite
        :id="deck.champion"
        ref="left"
        :size="9"
        :loop="step === 'running' ? 'run' : 'breathing'"
      />
    </div>
    <div class="fighter right-fighter">
      <PixelSprite
        :id="rival.champion"
        ref="right"
        :size="9"
        is-flipped
        :loop="step === 'running' ? 'run' : 'breathing'"
      />
    </div>

    <div class="name left-name">
      <strong>{{ playerName }}</strong>
      <span>{{ nameOf(deck.coverId) }}</span>
    </div>
    <div class="name right-name">
      <strong>{{ rivalName }}</strong>
      <span>{{ nameOf(rival.coverId) }}</span>
    </div>

    <span ref="middle" class="middle" />
    <strong v-if="step === 'ready'" class="versus">VS</strong>
    <i v-if="step === 'ready'" class="flash" />

    <div v-if="step === 'ready'" class="actions">
      <button ref="enter" class="enter px-cut" @click="enterBattle">
        {{ duel?.isWatched ? 'Watch the game' : 'Enter battle' }}
      </button>
      <button class="leave" @click="cancelSearch">Back to the client</button>
      <small>
        The prototype stops here: this opens mission 1 on the real board
      </small>
    </div>
  </div>
</template>

<style scoped lang="postcss">
.match-found {
  position: absolute;
  inset: 0;
  z-index: 60;
  overflow: hidden;
  background: var(--ink);
  animation: appear 0.12s;
}
@keyframes appear {
  from {
    opacity: 0;
  }
}

/* two halves slam together along a slanted cut */
.side {
  position: absolute;
  inset: 0;
  /* wide enough to hide the black edges of the images */
  background-size: max(112vw, 112dvh * 16 / 9) auto;
  background-position: center;
  background-blend-mode: hard-light, normal;
}
.left-side {
  clip-path: polygon(0 0, 57% 0, 43% 100%, 0 100%);
  background-image:
    linear-gradient(
      90deg,
      color-mix(in srgb, var(--left) 60%, var(--ink)),
      rgb(from var(--ink) r g b / 0.7)
    ),
    url('@/assets/backgrounds/ranked.jpg');
  animation: from-left 0.45s cubic-bezier(0.2, 1, 0.3, 1);
}
.right-side {
  clip-path: polygon(57.4% 0, 100% 0, 100% 100%, 43.4% 100%);
  background-image:
    linear-gradient(
      -90deg,
      color-mix(in srgb, var(--right) 60%, var(--ink)),
      rgb(from var(--ink) r g b / 0.7)
    ),
    url('@/assets/backgrounds/lobbies.jpg');
  animation: from-right 0.45s cubic-bezier(0.2, 1, 0.3, 1);
}
@keyframes from-left {
  from {
    transform: translateX(-60%);
  }
}
@keyframes from-right {
  from {
    transform: translateX(60%);
  }
}
.lines {
  position: absolute;
  inset: 0;
  background: repeating-linear-gradient(
    0deg,
    #fff0 0 3.4rem,
    #ffffff1c 3.4rem 3.7rem,
    #fff0 3.7rem 8.2rem
  );
  mask: linear-gradient(90deg, #000, #0000 35% 65%, #000);
  .is-ready & {
    opacity: 0;
    transition: opacity 0.4s;
  }
}

.fighter {
  position: absolute;
  bottom: 31%;
}
.left-fighter {
  left: 33%;
  animation: run-left 0.85s cubic-bezier(0.25, 0.6, 0.5, 1);
}
.right-fighter {
  left: 67%;
  animation: run-right 0.85s cubic-bezier(0.25, 0.6, 0.5, 1);
}
@keyframes run-left {
  from {
    left: -20%;
  }
}
@keyframes run-right {
  from {
    left: 120%;
  }
}

.name {
  position: absolute;
  bottom: 13%;
  strong {
    display: block;
    font: 800 4.4rem/1 var(--display);
    text-shadow: 0 0.25rem 0 var(--ink);
  }
  span {
    font-size: 1.5rem;
    font-weight: 700;
  }
  animation: proto-in 0.7s var(--spring) backwards 0.3s;
}
.left-name {
  left: 6rem;
  --from: -10rem 0;
  span {
    color: var(--left);
  }
}
.right-name {
  right: 6rem;
  text-align: right;
  --from: 10rem 0;
  span {
    color: var(--right);
  }
}

.middle {
  position: absolute;
  left: 50%;
  top: 48%;
}
.versus {
  position: absolute;
  left: 50%;
  top: 26%;
  translate: -50% -50%;
  font: 900 15rem/1 var(--display);
  text-shadow:
    0 0.6rem 0 var(--ink),
    0 0 4rem #ffffff99;
  animation: stamp 0.45s cubic-bezier(0.2, 1.4, 0.4, 1);
}
@keyframes stamp {
  from {
    scale: 5;
    opacity: 0;
    rotate: -14deg;
  }
}
.flash {
  position: absolute;
  inset: 0;
  background: white;
  opacity: 0;
  pointer-events: none;
  animation: flash 0.5s ease-out;
}
@keyframes flash {
  from {
    opacity: 0.9;
  }
}

.actions {
  position: absolute;
  left: 50%;
  bottom: 3rem;
  translate: -50%;
  width: max-content;
  display: grid;
  justify-items: center;
  gap: 0.8rem;
  text-align: center;
  animation: proto-in 0.6s var(--spring) backwards 0.45s;
  small {
    white-space: nowrap;
    font-size: 1rem;
    color: var(--soft);
  }
}
.enter {
  padding: 1.1rem 3.2rem 1.3rem;
  font: 800 2.6rem/1 var(--display);
  background: linear-gradient(
    #a5fbff,
    #38d3ea 12%,
    #1498c4 52%,
    #0d6f9c 54%,
    #1287b2
  );
  text-shadow: 0 0.2rem 0 #06385499;
  transition: scale 0.45s var(--spring);
  &:hover {
    scale: 1.07;
  }
  &:active {
    scale: 0.95;
  }
}
.leave {
  font-size: 1.15rem;
  font-weight: 700;
  text-decoration: underline;
  text-underline-offset: 0.3em;
}
</style>
