<script setup lang="ts">
import {
  useGameClient,
  useGameUi,
  useMyPlayer
} from '../../composables/useGameClient';
import type { CardViewModel } from '@game/engine/src/client/view-models/card.model';
import { CARD_KINDS } from '@game/engine/src/card/card.enums';
import GameCard from '../GameCard.vue';
import BoardCardKeywordFX from './BoardCardKeywordFX.vue';
import { useBoardCardKeywords } from './useBoardCardKeywords';
import AbilityMenu from './AbilityMenu.vue';
import InspectableCard from '@/card/components/InspectableCard.vue';
import { useBoardCardAnimationSequence } from './useBoardCardAnimationSequence';
import { useBoardCardFxEvents } from './useBoardCardFx';
import { useBoardCardInteraction } from './useBoardCardInteraction';
import BoardCardSpriteFX from './BoardCardSpriteFX.vue';
import BoardCardPlayFX from './BoardCardPlayFX.vue';
import UiSimpleTooltip from '@/ui/components/UiSimpleTooltip.vue';
import { Icon } from '@iconify/vue';
import { useBattleLogHighlight } from '../../composables/useBattleLogHighlight';
import { useDropTargetHover } from '../../composables/useDropTargetHover';
import { assets } from '@/assets';
import DissolveFilter from '@/shared/components/DissolveFilter.vue';
import { useBurnDissolve } from '@/shared/composables/vfx/useBurnDissolve';
import { usePreferredReducedMotion } from '@vueuse/core';
import { emberBurst } from './deathFx';
import {
  landingShakeStrength,
  shakeScreen
} from '../../composables/useScreenShake';

const {
  card,
  isShaking = false,
  variant = 'small',
  pixelScale
} = defineProps<{
  card: CardViewModel;
  isShaking?: boolean;
  variant?: 'default' | 'small';
  pixelScale?: number;
}>();

const ui = useGameUi();
const { playerId } = useGameClient();
const element = ref<HTMLElement>();

const {
  animationSequence,
  resetAnimationSequence,
  addOnAnimationSequenceEndCallback,
  onAnimationSequenceEnd,
  playSelectedAnimationSequence,
  playAttackAnimationSequence,
  playHitSequence,
  shouldRepeat,
  playDeathAnimationSequence
} = useBoardCardAnimationSequence(card);

const {
  isSelected,
  hasAvailableAbilities,
  isTargetable,
  canAttack,
  onMouseup
} = useBoardCardInteraction(computed(() => card));

watch(isSelected, selected => {
  if (!selected) {
    resetAnimationSequence();
  } else {
    playSelectedAnimationSequence();
  }
});

onMounted(() => {
  element.value = ui.value.DOMSelectors.cardOnBoard(card.id).element!;
});

const unitEl = useTemplateRef('unit');
const playFx = useTemplateRef('playFx');

// a secret is set face down: its own sound would tell which one it is, so it only plays once triggered
const landingSound = computed(() =>
  card.kind === CARD_KINDS.SECRET ? undefined : card.sounds.play
);

// The HP shown drops on impact: the state only catches up once the whole action has played out,
// and hands over a new card then, which drops the override.
const hpOverride = ref<number | null>(null);
watch(
  () => card,
  () => {
    hpOverride.value = null;
  }
);
const onDamaged = (amount: number) => {
  if (card.hp === null) return;
  hpOverride.value = Math.max(0, (hpOverride.value ?? card.hp) - amount);
};

// a destroyed card burns away, as a rerolled card does in a booster pack
const BURN_DURATION = 700;
const burn = useBurnDissolve();
const isBurning = ref(false);
// a different pattern for each card, so two cards destroyed together do not burn alike
const burnSeed = Math.floor(Math.random() * 1000);
const reducedMotion = usePreferredReducedMotion();
const vanish = async () => {
  if (reducedMotion.value === 'reduce') {
    await unitEl.value?.animate([{ opacity: 1 }, { opacity: 0 }], {
      duration: 350,
      fill: 'forwards'
    }).finished;
    return;
  }
  isBurning.value = true;
  // it goes up in embers, with a jolt
  if (unitEl.value) emberBurst(unitEl.value);
  shakeScreen(4);
  await burn.play(BURN_DURATION);
};

const {
  isBeingPlayed,
  isSecretTriggering,
  isScoring,
  isAttacking,
  isTakingDamage,
  isGettingHealed,
  latestDamageAmount,
  latestDamageDirection,
  damageHitCount,
  latestHealAmount
} = useBoardCardFxEvents(card, unitEl, {
  onPlay: (el, options) =>
    playFx.value?.play(el, {
      ...options,
      // a heavier card lands harder
      onImpact: () => shakeScreen(landingShakeStrength(card.manaCost ?? 0))
    }),
  onAttack: playAttackAnimationSequence,
  onDestroy: playDeathAnimationSequence,
  onVanish: vanish,
  onHit: playHitSequence,
  onDamaged,
  onSequenceEnd: addOnAnimationSequenceEndCallback
});

const damageNumberStyle = computed(() => {
  const amount = latestDamageAmount.value ?? 0;
  // away from the blow and up, or straight up when it came from nowhere on the board
  const direction = latestDamageDirection.value ?? { x: 0, y: 0 };
  return {
    '--damage-scale': 1 + Math.min(amount, 10) * 0.08,
    '--fly-x': `${direction.x * 28}px`,
    '--fly-y': `${direction.y * 16 - 26}px`
  };
});

const shouldScaleSprite = computed(() => {
  return card.kind !== CARD_KINDS.LOCATION;
});

const isHovered = computed(() => ui.value.hoveredCard?.equals(card));

const keywords = useBoardCardKeywords(computed(() => card));
const keywordFxPhase = Math.random();

const battleLogHighlight = useBattleLogHighlight();

const myPlayer = useMyPlayer();
const isFaceDown = computed(
  () => !card.isRevealed && !card.player.equals(myPlayer.value)
);
const isShowingAbilities = computed(
  () =>
    isHovered.value &&
    card.player.equals(myPlayer.value) &&
    card.abilityActions.length > 0
);

const dropTargetHover = useDropTargetHover();
const onMouseenter = () => {
  if (!isFaceDown.value) {
    ui.value.hover(card);
  }
  // a card picked as the target of the card being dragged from the hand
  if (isTargetable.value && ui.value.draggedCard) {
    dropTargetHover.enter(card.id);
  }
};
const onMouseleave = () => {
  ui.value.unhover();
  dropTargetHover.leave(card.id);
};
onUnmounted(() => dropTargetHover.leave(card.id));
</script>

<template>
  <div
    v-if="card"
    ref="unit"
    :id="ui.DOMSelectors.cardOnBoard(card.id)?.id"
    class="board-card"
    :class="[
      {
        'is-ally': card.player.id === playerId,
        'is-enemy': card.player.id !== playerId,
        'is-exhausted': card.isExhausted,
        'is-selected': ui.selectedCard?.equals(card),
        'is-log-highlighted': battleLogHighlight === card.id,
        'is-being-played': isBeingPlayed,
        'is-scoring': isScoring,
        'is-attacking': isAttacking,
        'is-taking-damage': isTakingDamage,
        'is-getting-healed': isGettingHealed,
        'has-ability': hasAvailableAbilities,
        'is-showing-abilities': isShowingAbilities,
        'is-shaking': isShaking,
        'is-targetable': isTargetable,
        'is-attackable': canAttack,
        'is-stealthed': keywords.stealth,
        'is-ephemeral': keywords.ephemeral,
        'is-stunned': keywords.stunned
      }
    ]"
    :style="[
      { '--pixel-scale': pixelScale ?? 1 },
      isBurning && { filter: `url(#${burn.filterId})` }
    ]"
    @mouseup="onMouseup"
    @mouseenter="onMouseenter"
    @mouseleave="onMouseleave"
  >
    <BoardCardKeywordFX
      :keywords="keywords"
      layer="back"
      :phase="keywordFxPhase"
    />

    <Transition>
      <div v-if="card.hasMovedThisTurn" class="moved-badge">
        <UiSimpleTooltip use-portal side="right" :side-offset="12">
          <template #trigger>
            <Icon icon="mdi:shoe-print" />
          </template>
          Already moved this turn
        </UiSimpleTooltip>
      </div>
    </Transition>

    <InspectableCard :card-id="card.id" side="right" :side-offset="20">
      <GameCard
        :variant
        :card-id="card.id"
        show-stats
        :pixel-scale="pixelScale"
        :overrides="{
          atk: card.atk,
          hp: hpOverride ?? card.hp,
          commandment: card.commandment
        }"
        :animation-sequence="animationSequence"
        :sprite-scale="shouldScaleSprite ? 1.5 : 1"
        :repeat-animation="shouldRepeat"
        @art-sequence-end="onAnimationSequenceEnd"
      >
        <template #behind-art>
          <BoardCardKeywordFX
            :keywords="keywords"
            layer="behind-art"
            :phase="keywordFxPhase"
          />
        </template>
      </GameCard>
    </InspectableCard>

    <BoardCardKeywordFX
      :keywords="keywords"
      layer="front"
      :phase="keywordFxPhase"
    />

    <BoardCardPlayFX ref="playFx" :landing-sound="landingSound" />

    <Transition name="secret-triggered">
      <img
        v-if="isSecretTriggering"
        :src="assets['ui/secret-triggered'].path"
        class="secret-triggered-mark"
        alt=""
      />
    </Transition>

    <Transition>
      <AbilityMenu
        v-if="isHovered"
        :card="card"
        use-portal
        class="abilities"
        :class="variant"
        :actions-side="variant === 'small' ? 'bottom' : 'top'"
      />
    </Transition>

    <BoardCardSpriteFX
      :latest-damage-amount="latestDamageAmount"
      :latest-heal-amount="latestHealAmount"
    />

    <!-- reaches far past the card: its sprite and the damage it took overflow it -->
    <DissolveFilter
      v-if="isBurning"
      :id="burn.filterId"
      :progress="burn.progress.value"
      :noise-frequency="0.09"
      :seed="burnSeed"
      :region="100"
    />

    <Transition>
      <div class="heal" v-if="latestHealAmount">{{ latestHealAmount }}</div>
    </Transition>
    <!-- pops, bigger for a bigger hit, then flies away from the blow -->
    <div
      v-if="latestDamageAmount"
      :key="damageHitCount"
      class="damage"
      :style="damageNumberStyle"
    >
      {{ latestDamageAmount }}
    </div>
  </div>
</template>

<style scoped lang="postcss">
@keyframes log-highlight-pulse {
  from {
    box-shadow: 0 0 8px 2px hsl(var(--color-primary-hsl) / 0.4);
  }
  to {
    box-shadow: 0 0 24px 8px hsl(var(--color-primary-hsl) / 0.8);
  }
}

.test {
  width: var(--card-small-v3-width);
  height: var(--card-small-v3-height);
  background: linear-gradient(yellow, orange);
}

.board-card {
  /* width: var(--card-small-v2-width);
  height: var(--card-small-v2-height); */
  transition: all 0.3s var(--ease-2);
  position: relative;
  transform-style: preserve-3d;

  &.is-selected {
    translate: 0 -6px;
    box-shadow: 0 6px 30px 4px black;
  }

  &.is-log-highlighted {
    outline: solid 3px var(--primary);
    outline-offset: 2px;
    animation: log-highlight-pulse 1s var(--ease-in-out-2) infinite alternate;
  }

  &.is-exhausted:not(.is-being-played):not(.is-scoring) {
    rotate: 5deg;

    &:deep(.art) {
      filter: grayscale(85%) brightness(50%);
    }
  }

  &.is-stealthed:deep(.art) {
    opacity: 0.8;
  }

  /* exhausted minions are already darker than this */
  &.is-stunned:not(.is-exhausted):deep(.art) {
    filter: saturate(55%) brightness(65%);
  }

  &.is-ephemeral:deep(.art) {
    opacity: 0.6;
  }

  &.is-targetable {
    --shadow-color: var(--orange-4);
    filter: drop-shadow(0 0 6px var(--shadow-color));
    translate: 0 -8px;
    box-shadow: 0 0px 20px 0 var(--shadow-color);

    &:hover {
      --shadow-color: var(--green-3);
    }
  }

  &.is-attackable {
    --shadow-color: var(--red-5);
    filter: drop-shadow(0 0 6px var(--shadow-color));
    translate: 0 -8px;
    box-shadow: 0 0px 20px 0 var(--shadow-color);

    &:hover {
      --shadow-color: var(--red-4);
    }
  }

  &.is-getting-healed {
    &:deep(.sprite) {
      animation: unit-get-healed 0.3s ease-in-out;
    }
  }

  &.is-shaking {
    animation: var(--animation-shake-x);
    animation-duration: 0.3s;
  }

  &.has-ability {
    filter: drop-shadow(0 0 8px var(--yellow-3));
  }
}

.abilities {
  position: absolute;
  left: 50%;
  translate: -50% 0;
  transform: translateZ(2px);
  &.default {
    top: 7px;
  }
  /* mostly over the card: the abilities hide as soon as the mouse leaves it, so they must be easy to reach from inside */
  &.small {
    bottom: 0px;
  }
  &.v-enter-active,
  &.-leave-active {
    transition: all 0.2s var(--ease-2);
  }
  &.v-enter-from,
  &.-leave-to {
    opacity: 0.5;
    transform: translateZ(2px) translateY(-5px);
  }
}

.heal {
  z-index: 1;
  position: absolute;
  inset: 0;
  pointer-events: none;
  display: grid;
  place-items: center;
  font-size: var(--font-size-7);
  font-weight: var(--font-weight-9);
  -webkit-text-stroke: 8px black;
  paint-order: stroke fill;
  transform: translateZ(3px);
  translate: 0 -75px;

  &.v-enter-active,
  &.v-leave-active {
    transition:
      opacity 0.3s var(--ease-2),
      transform 0.5s var(--ease-bounce-2);
  }

  &.v-enter-from {
    transform: translateZ(3px) translateY(24px) scale(0.5);
    opacity: 0;
  }

  &.v-leave-to {
    opacity: 0;
  }
}

.heal {
  color: var(--green-9);
}

@keyframes damage-pop {
  0% {
    opacity: 0;
    transform: translateZ(3px) scale(0.3);
  }
  12% {
    opacity: 1;
    transform: translateZ(3px) scale(calc(var(--damage-scale) * 1.45));
  }
  24% {
    transform: translateZ(3px) scale(var(--damage-scale));
  }
  70% {
    opacity: 1;
  }
  100% {
    opacity: 0;
    transform: translateZ(3px) translate(var(--fly-x), var(--fly-y))
      scale(calc(var(--damage-scale) * 0.85));
  }
}

.damage {
  z-index: 1;
  position: absolute;
  inset: 0;
  pointer-events: none;
  display: grid;
  place-items: center;
  font-size: var(--font-size-7);
  font-weight: var(--font-weight-9);
  -webkit-text-stroke: 8px black;
  paint-order: stroke fill;
  translate: 0 -75px;
  color: var(--red-9);
  animation: damage-pop 1s var(--ease-out-3) both;
  @media (prefers-reduced-motion: reduce) {
    animation: fade-out 1s ease-in both;
  }
}

@keyframes fade-out {
  70% {
    opacity: 1;
  }
  to {
    opacity: 0;
  }
}

.secret-triggered-mark {
  position: absolute;
  top: -50%;
  left: 50%;
  z-index: 2;
  width: calc(16px * 3);
  height: calc(26px * 3);
  margin: calc(-26px * 3 / 2) 0 0 calc(-16px * 3 / 2);
  image-rendering: pixelated;
  pointer-events: none;
  transform: translateZ(10px);
  filter: drop-shadow(0 0 6px black);
  animation: secret-triggered-bob 0.5s var(--ease-in-out-2) 0.3s infinite
    alternate;

  &.secret-triggered-enter-active {
    transition:
      opacity 0.2s var(--ease-2),
      scale 0.3s var(--ease-bounce-2);
  }
  &.secret-triggered-leave-active {
    transition: opacity 0.15s var(--ease-2);
  }
  &.secret-triggered-enter-from {
    opacity: 0;
    scale: 0.3;
  }
  &.secret-triggered-leave-to {
    opacity: 0;
  }
}

@keyframes secret-triggered-bob {
  to {
    translate: 0 -6px;
  }
}

.moved-badge {
  position: absolute;
  bottom: 2px;
  left: 50%;
  translate: -50% 0;
  z-index: 1;
  transform: translateZ(10px);
  display: grid;
  place-items: center;
  width: 20px;
  aspect-ratio: 1;
  border-radius: var(--radius-round);
  background: hsl(340 60% 8% / 0.9);
  border: 1px solid var(--red-7);
  box-shadow: 0 0 4px var(--red-8);
  color: var(--red-7);
  font-size: 13px;
  pointer-events: auto;
  transition: bottom 0.15s var(--ease-2);

  /* above the abilities, so it does not take their clicks */
  .is-showing-abilities > & {
    bottom: 27px;
  }

  &.v-enter-active,
  &.v-leave-active {
    transition:
      bottom 0.15s var(--ease-2),
      opacity 0.2s var(--ease-2),
      scale 0.3s var(--ease-bounce-2);
  }
  &.v-enter-from,
  &.v-leave-to {
    opacity: 0;
    scale: 0.5;
  }
}

@keyframes unit-get-healed {
  50% {
    filter: sepia(0%) hue-rotate(30deg) brightness(125%) saturate(180%)
      drop-shadow(0 0 10px lime);
  }
}
</style>
