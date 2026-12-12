<script setup lang="ts">
import { assets } from '@/assets';
import FactionIcon from '@/card/components/FactionIcon.vue';
import {
  FACTIONS,
  type DeckFactionId
} from '@game/engine/src/card/factions/factions';
import type { Nullable } from '@game/shared';

export type VersusPlayer = {
  username: string;
  // legacy decks may have none
  factionId: DeckFactionId | null;
};

const { players, isReady, statusText } = defineProps<{
  // left, then right. Null until the game infos are loaded
  players: Nullable<[VersusPlayer, VersusPlayer]>;
  // the game is ready to be shown: the gate opens
  isReady: boolean;
  statusText?: string;
}>();

const emit = defineEmits<{ opened: [] }>();

// the panels slam together, then the VS lands: the gate never opens before that is over
const MIN_INTRO_DURATION_MS = 1600;
// matches the gate-out animation, delay included
const OPENING_DURATION_MS = 1250;

// a bright accent, and a deep shade of it for the background
const FACTION_COLORS: Record<DeckFactionId, { accent: string; deep: string }> =
  {
    LYONAR: { accent: '43 95% 60%', deep: '35 55% 9%' },
    SONGHAI: { accent: '355 85% 58%', deep: '355 55% 9%' },
    VETRUVIAN: { accent: '28 90% 58%', deep: '25 50% 9%' },
    ABYSSIAN: { accent: '275 70% 62%', deep: '275 50% 10%' },
    MAGMAR: { accent: '110 60% 48%', deep: '120 45% 7%' },
    VANAR: { accent: '200 90% 65%', deep: '210 55% 10%' }
  };
const NEUTRAL_COLORS = { accent: '220 10% 62%', deep: '222 20% 8%' };

const colorsOf = (player: Nullable<VersusPlayer>) => {
  const colors = player?.factionId
    ? FACTION_COLORS[player.factionId]
    : NEUTRAL_COLORS;
  return { '--accent-hsl': colors.accent, '--deep-hsl': colors.deep };
};

const sides = computed(() => [
  { key: 'left', player: players?.[0] },
  { key: 'right', player: players?.[1] }
]);

const isIntroOver = ref(false);
const isOpening = ref(false);

let timeout: ReturnType<typeof setTimeout> | undefined;
let frame: number | undefined;
onMounted(() => {
  timeout = setTimeout(() => {
    isIntroOver.value = true;
  }, MIN_INTRO_DURATION_MS);
});
onBeforeUnmount(() => {
  clearTimeout(timeout);
  if (frame) cancelAnimationFrame(frame);
});

watch(
  () => isReady && isIntroOver.value,
  canOpen => {
    if (!canOpen || isOpening.value) return;
    // the game scene mounts in the same tick as it gets ready: let it paint first so the gate opens smoothly
    frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => {
        isOpening.value = true;
        timeout = setTimeout(() => emit('opened'), OPENING_DURATION_MS);
      });
    });
  },
  { immediate: true }
);
</script>

<template>
  <div
    class="versus-screen"
    :class="{ 'is-opening': isOpening }"
    role="status"
    aria-live="polite"
  >
    <div class="flash" />

    <div
      v-for="side in sides"
      :key="side.key"
      class="side"
      :class="side.key"
      :style="colorsOf(side.player)"
    >
      <div class="panel">
        <img
          v-if="side.player?.factionId"
          class="crest-watermark"
          :src="
            assets[
              `ui/faction-crest-${FACTIONS[side.player.factionId].name.toLowerCase()}`
            ]?.path
          "
          alt=""
        />
        <div class="speed-lines" />

        <div v-if="side.player" class="player">
          <div class="avatar-wrap">
            <img
              class="avatar"
              :src="assets['avatars/argeon'].path"
              :alt="`${side.player.username}'s avatar`"
            />
          </div>
          <p class="name">{{ side.player.username }}</p>
          <p v-if="side.player.factionId" class="faction">
            <FactionIcon :faction-id="side.player.factionId" />
            {{ FACTIONS[side.player.factionId].name }}
          </p>
        </div>
      </div>

      <div class="edge-glow">
        <div class="edge" />
      </div>
    </div>

    <div class="vs-wrap">
      <div class="vs-burst" />
      <span class="vs" aria-label="versus">VS</span>
    </div>

    <p v-if="statusText" class="status">
      {{ statusText }}
      <span class="dots" aria-hidden="true">
        <span>.</span>
        <span>.</span>
        <span>.</span>
      </span>
    </p>
  </div>
</template>

<style scoped lang="postcss">
.versus-screen {
  /* the seam runs from --seam-top at the top to --seam-bottom at the bottom */
  --seam-top: 56%;
  --seam-bottom: 44%;
  --seam-width: 3px;
  --slam-at: 0.45s;

  position: fixed;
  inset: 0;
  z-index: 1100;
  overflow: hidden;
  background: black;
  color: white;
  animation: shake 0.35s var(--slam-at) linear both;

  &.is-opening {
    pointer-events: none;
    background: transparent;
  }
}

.flash {
  position: absolute;
  inset: 0;
  z-index: 3;
  background: white;
  opacity: 0;
  pointer-events: none;
  animation: flash 0.45s var(--slam-at) ease-out both;
}

.side {
  position: absolute;
  inset: 0;
  will-change: transform;

  &.left {
    --panel-shape: polygon(
      0 0,
      var(--seam-top) 0,
      var(--seam-bottom) 100%,
      0 100%
    );
    --toward-seam: to right;
    --out: -105%;
    animation: slide-in-left 0.5s cubic-bezier(0.3, 0, 0.6, 1.25) both;
  }

  &.right {
    --panel-shape: polygon(
      var(--seam-top) 0,
      100% 0,
      100% 100%,
      var(--seam-bottom) 100%
    );
    --toward-seam: to left;
    --out: 105%;
    animation: slide-in-right 0.5s cubic-bezier(0.3, 0, 0.6, 1.25) both;
  }

  .is-opening & {
    animation: gate-out 0.9s 0.35s cubic-bezier(0.65, 0, 0.35, 1) both;
  }
}

.panel {
  position: absolute;
  inset: 0;
  overflow: hidden;
  clip-path: var(--panel-shape);
  background:
    radial-gradient(
      circle at var(--glow-x) 50%,
      hsl(var(--accent-hsl) / 0.45),
      transparent 45%
    ),
    linear-gradient(
      var(--toward-seam),
      hsl(var(--deep-hsl)) 0%,
      hsl(var(--accent-hsl) / 0.3) 45%,
      hsl(var(--deep-hsl)) 100%
    ),
    hsl(var(--deep-hsl));

  .left & {
    --glow-x: 24%;
  }
  .right & {
    --glow-x: 76%;
  }
}

.crest-watermark {
  position: absolute;
  top: 50%;
  width: min(75vh, 50vw);
  aspect-ratio: 1;
  image-rendering: pixelated;
  opacity: 0.08;

  .left & {
    left: 0;
    translate: -30% -50%;
    rotate: -12deg;
  }
  .right & {
    right: 0;
    translate: 30% -50%;
    rotate: 12deg;
  }
}

.speed-lines {
  position: absolute;
  inset: -20%;
  opacity: 0.35;
  background: repeating-linear-gradient(
    -78deg,
    transparent 0 46px,
    hsl(var(--accent-hsl) / 0.25) 46px 48px,
    transparent 48px 120px
  );
  mix-blend-mode: screen;
  animation: speed-lines 1.6s linear infinite;

  .right & {
    animation-direction: reverse;
  }
}

.player {
  position: absolute;
  top: 0;
  bottom: 0;
  /* stays clear of the seam and the VS */
  width: 36%;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: var(--size-3);
  text-align: center;

  .left & {
    left: 5%;
    animation: info-in-left 0.6s calc(var(--slam-at) + 0.2s) var(--ease-out-3)
      both;
  }
  .right & {
    right: 5%;
    animation: info-in-right 0.6s calc(var(--slam-at) + 0.2s) var(--ease-out-3)
      both;
  }
}

.avatar-wrap {
  position: relative;
  display: grid;
  place-items: center;

  &::before {
    content: '';
    position: absolute;
    inset: -30%;
    z-index: -1;
    background: radial-gradient(
      closest-side,
      hsl(var(--accent-hsl) / 0.7),
      transparent
    );
    animation: pulse 2.4s ease-in-out infinite;
  }
}

.avatar {
  width: clamp(120px, 20vh, 188px);
  aspect-ratio: 1;
  image-rendering: pixelated;
  filter: drop-shadow(0 6px 16px black);

  .right & {
    scale: -1 1;
  }
}

.name {
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-family: 'Cinzel Decorative', serif;
  font-weight: 900;
  font-size: clamp(var(--font-size-4), 3.6vw, var(--font-size-7));
  line-height: 1.1;
  letter-spacing: 0.04em;
  color: #fdf3d8;
  text-shadow:
    0 2px 0 black,
    0 0 18px hsl(var(--accent-hsl) / 0.8),
    0 6px 24px black;
}

.faction {
  display: flex;
  align-items: center;
  gap: var(--size-2);
  padding: var(--size-1) var(--size-4);
  font-weight: 700;
  font-size: var(--font-size-3);
  letter-spacing: 0.3em;
  text-transform: uppercase;
  color: hsl(var(--accent-hsl));
  background: linear-gradient(
    to right,
    transparent,
    hsl(var(--accent-hsl) / 0.2),
    transparent
  );
  border-block: solid 1px hsl(var(--accent-hsl) / 0.5);

  .faction-icon {
    --pixel-scale: 1.5;
  }
}

/* filter on the wrapper, clip on the child: otherwise the glow gets clipped away */
.edge-glow {
  position: absolute;
  inset: 0;
  pointer-events: none;
  filter: drop-shadow(0 0 6px hsl(var(--accent-hsl)))
    drop-shadow(0 0 14px hsl(var(--accent-hsl) / 0.8));
}

.edge {
  position: absolute;
  inset: 0;
  background: linear-gradient(white, hsl(var(--accent-hsl)), white);

  .left & {
    clip-path: polygon(
      calc(var(--seam-top) - var(--seam-width)) 0,
      var(--seam-top) 0,
      var(--seam-bottom) 100%,
      calc(var(--seam-bottom) - var(--seam-width)) 100%
    );
  }
  .right & {
    clip-path: polygon(
      var(--seam-top) 0,
      calc(var(--seam-top) + var(--seam-width)) 0,
      calc(var(--seam-bottom) + var(--seam-width)) 100%,
      var(--seam-bottom) 100%
    );
  }
}

.vs-wrap {
  position: absolute;
  top: 50%;
  left: 50%;
  z-index: 2;
  translate: -50% -50%;
  display: grid;
  place-items: center;

  .is-opening & {
    animation: vs-out 0.35s ease-in both;
  }
}

.vs-burst {
  grid-area: 1 / 1;
  width: 30vh;
  aspect-ratio: 1;
  border-radius: 50%;
  background:
    radial-gradient(closest-side, hsl(45 100% 70% / 0.9), transparent 70%),
    repeating-conic-gradient(
      hsl(45 100% 70% / 0.35) 0deg 6deg,
      transparent 6deg 20deg
    );
  mask: radial-gradient(closest-side, black 40%, transparent);
  animation:
    burst-in 0.6s calc(var(--slam-at) + 0.15s) var(--ease-out-3) both,
    spin 16s linear infinite;
}

.vs {
  grid-area: 1 / 1;
  font-family: 'Cinzel Decorative', serif;
  font-weight: 900;
  font-size: clamp(4rem, 13vh, 9rem);
  line-height: 1;
  font-style: italic;
  letter-spacing: -0.05em;
  padding-inline: 0.15em;
  background: linear-gradient(
    to bottom,
    #fffbe9 0%,
    #f8e2a0 45%,
    #c8902f 55%,
    #f5d27a 100%
  );
  background-clip: text;
  color: transparent;
  -webkit-text-stroke: 2px hsl(30 60% 15%);
  filter: drop-shadow(0 0 12px hsl(45 100% 55% / 0.8))
    drop-shadow(0 6px 0 black);
  animation: vs-slam 0.5s calc(var(--slam-at) + 0.1s)
    cubic-bezier(0.5, 0, 0.75, 0) both;
}

.status {
  position: absolute;
  bottom: var(--size-8);
  left: 50%;
  z-index: 2;
  translate: -50% 0;
  padding: var(--size-2) var(--size-5);
  font-size: var(--font-size-2);
  letter-spacing: 0.2em;
  text-transform: uppercase;
  white-space: nowrap;
  color: var(--text-2);
  background: linear-gradient(
    to right,
    transparent,
    hsl(0 0% 0% / 0.75) 20% 80%,
    transparent
  );
  animation: fade-in 0.5s 1s both;

  .is-opening & {
    animation: vs-out 0.25s ease-in both;
  }
}

.dots span {
  animation: dot 1.2s infinite;
  &:nth-child(2) {
    animation-delay: 0.2s;
  }
  &:nth-child(3) {
    animation-delay: 0.4s;
  }
}

@keyframes slide-in-left {
  from {
    transform: translateX(-100%);
  }
  to {
    transform: translateX(0);
  }
}

@keyframes slide-in-right {
  from {
    transform: translateX(100%);
  }
  to {
    transform: translateX(0);
  }
}

@keyframes gate-out {
  from {
    transform: translateX(0);
  }
  to {
    transform: translateX(var(--out));
  }
}

@keyframes shake {
  0%,
  100% {
    translate: 0 0;
  }
  20% {
    translate: -8px 3px;
  }
  40% {
    translate: 7px -4px;
  }
  60% {
    translate: -5px 2px;
  }
  80% {
    translate: 3px -1px;
  }
}

@keyframes flash {
  0% {
    opacity: 0.7;
  }
  100% {
    opacity: 0;
  }
}

@keyframes info-in-left {
  from {
    opacity: 0;
    transform: translateX(-60px);
  }
}

@keyframes info-in-right {
  from {
    opacity: 0;
    transform: translateX(60px);
  }
}

@keyframes vs-slam {
  from {
    opacity: 0;
    scale: 3.5;
  }
  to {
    opacity: 1;
    scale: 1;
  }
}

@keyframes vs-out {
  to {
    opacity: 0;
    scale: 1.3;
  }
}

@keyframes burst-in {
  from {
    opacity: 0;
    scale: 0.2;
  }
}

@keyframes spin {
  to {
    rotate: 1turn;
  }
}

@keyframes speed-lines {
  to {
    background-position: 120px 0;
  }
}

@keyframes pulse {
  50% {
    opacity: 0.55;
    scale: 0.92;
  }
}

@keyframes fade-in {
  from {
    opacity: 0;
  }
}

@keyframes dot {
  0%,
  60%,
  100% {
    opacity: 0.2;
  }
  30% {
    opacity: 1;
  }
}

@media (prefers-reduced-motion: reduce) {
  .versus-screen,
  .flash,
  .side,
  .player,
  .vs,
  .vs-burst,
  .speed-lines,
  .avatar-wrap::before,
  .is-opening .side,
  .is-opening .vs-wrap,
  .is-opening .status {
    animation: none;
  }

  /* no gate: the whole screen fades out */
  .versus-screen.is-opening {
    transition: opacity 0.6s 0.35s;
    opacity: 0;
  }
}
</style>
