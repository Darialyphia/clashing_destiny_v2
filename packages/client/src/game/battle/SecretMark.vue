<script setup lang="ts">
import SmallCardBack from '@/card/components/SmallCardBack.vue';
import { assets } from '@/assets';
import type { BattleSide, SetSecret } from './battle';
import { useBattleStage } from './useBattleStage';
import { useDetailsOf } from './useCardDetails';
import type { DropState } from './useCardPlay';

/** The secret a player may set face down on a battlefield: there is room for one. They can still read their own. */
const {
  secret,
  side,
  scale,
  dropState = null
} = defineProps<{
  secret: SetSecret | null;
  side: BattleSide;
  scale: number;
  /** a secret is being dragged, and there is room for it here */
  dropState?: DropState | null;
}>();
const { unit } = useBattleStage();
const details = useDetailsOf(
  computed(() => {
    const face = secret?.face;
    return face ? { face } : null;
  })
);
</script>

<template>
  <div
    class="secret"
    :class="dropState"
    :data-land="dropState ? '' : undefined"
    :style="{ '--s': `${scale * unit}px` }"
    :aria-label="secret ? 'A secret is set here' : undefined"
    @contextmenu.prevent
    v-on="details"
  >
    <Transition name="set">
      <div
        v-if="secret"
        :id="secret.id"
        class="card"
        :class="[side, { 'is-triggered': secret.isTriggered }]"
      >
        <SmallCardBack class="back" />
        <img
          v-if="secret.isTriggered"
          class="alert"
          :src="assets['ui/secret-triggered'].path"
          alt="This secret is triggered"
        />
        <span v-else class="outlined mark">?</span>
      </div>
    </Transition>
  </div>
</template>

<style scoped lang="postcss">
.secret {
  touch-action: none;
  user-select: none;
  -webkit-touch-callout: none;
  position: relative;
  flex: none;
  width: calc(var(--s) * 97);
  height: calc(var(--s) * 81);
}
.secret.possible,
.secret.aimed {
  background: url('@/assets/ui/board-small-card-slot-targetable.png') center /
    100% 100% no-repeat;
  image-rendering: pixelated;
}
.secret.aimed {
  scale: 1.15;
  filter: drop-shadow(0 0 calc(var(--s) * 12) #ffd873);
}
.secret {
  transition: scale 0.18s var(--spring);
}
.card {
  position: absolute;
  inset: 0;
}
.set-enter-active {
  animation: set 0.34s var(--ease-out-3);
}
@keyframes set {
  from {
    opacity: 0;
    transform: scale(1.7) rotate(-8deg);
  }
  60% {
    opacity: 1;
    transform: scale(0.9);
  }
}
/* it becomes the card that is shown */
.set-leave-active {
  transition:
    opacity 0.16s ease,
    scale 0.16s ease-in;
}
.set-leave-to {
  opacity: 0;
  scale: 1.7;
}
.card.is-triggered {
  --glow: #35d6ff;
  z-index: 2;
  animation: triggered 0.75s var(--ease-out-3) both;
  filter: drop-shadow(0 0 calc(var(--u) * 3) #fff)
    drop-shadow(0 0 calc(var(--u) * 12) var(--glow));
  &.theirs {
    --glow: #ff3d3d;
  }
}
@keyframes triggered {
  0% {
    transform: none;
  }
  22% {
    transform: scale(1.5) rotate(-7deg);
  }
  36% {
    transform: scale(1.4) rotate(6deg);
  }
  50% {
    transform: scale(1.4) rotate(-4deg);
  }
  64%,
  100% {
    transform: scale(1.4);
  }
}
.alert {
  position: absolute;
  left: 50%;
  top: 50%;
  height: calc(var(--s) * 58);
  translate: -50% -50%;
  image-rendering: pixelated;
}
@media (prefers-reduced-motion: reduce) {
  .card.is-triggered {
    animation: none;
  }
}
.back {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  background: url('@/assets/ui/card/v3/card-back-small.png') center / 100% 100%;
  filter: drop-shadow(0 calc(var(--s) * 4) calc(var(--s) * 3) #0d0a1199);
}
.mark {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  font: 900 calc(var(--s) * 44) / 1 var(--display);
  color: #e6c8ff;
  text-shadow: 0 0 calc(var(--s) * 12) #a95cff;
}
</style>
