<script setup lang="ts">
import {
  useCard,
  useFxEvent,
  useGameUi,
  useMyPlayer
} from '../composables/useGameClient';
import type { AnimationName } from '@game/engine/src/game/game.enums';
import Card from '@/card/components/cardV3/index.vue';
import SmallCard from '@/card/components/SmallCard.vue';
import { FX_EVENTS } from '@game/engine/src/client/controllers/fx-controller';
import { waitFor } from '@game/shared';
import { usePreferredReducedMotion } from '@vueuse/core';
import CardActionsPopover from './CardActionsPopover.vue';
import type { PopoverContentProps } from 'reka-ui';
import { CARD_LOCATIONS } from '@game/engine/src/card/card.enums';
import { formatAbilityText } from '@/utils/formatters';
import { provideRichTextContext } from '../composables/useRichText';
import { sprites } from '@/assets';
import { useSoundEffect } from '@/shared/composables/useSoundEffect';
const {
  cardId,
  actionsOffset = -50,
  actionsSide,
  actionsAlign = 'center',
  variant = 'default',
  isInteractive = true,
  showStats = false,
  useActionsPortal = true,
  showActionEmptyState = true,
  actionsPortalTarget = '#card-actions-portal',
  canTilt = false,
  overrides = {},
  pixelScale = 1,
  animationSequence,
  spriteScale = 1,
  repeatAnimation = true,
  disableHoverSound = false
} = defineProps<{
  cardId: string;
  actionsOffset?: number;
  actionsSide?: PopoverContentProps['side'];
  actionsAlign?: PopoverContentProps['align'];
  variant?: 'default' | 'small';
  isInteractive?: boolean;
  showDisabledMessage?: boolean;
  showModifiers?: boolean;
  showStats?: boolean;
  useActionsPortal?: boolean;
  actionsPortalTarget?: string;
  showActionEmptyState?: boolean;
  modifiersPosition?: 'top' | 'bottom';
  canTilt?: boolean;
  overrides?: Record<string, any>;
  pixelScale?: number | null;
  animationSequence?: AnimationName[];
  spriteScale?: number;
  repeatAnimation?: boolean;
  disableHoverSound?: boolean;
}>();

const emit = defineEmits<{
  artSequenceEnd: [{ animationSequence: string[] }];
}>();

const card = useCard(computed(() => cardId));

const ui = useGameUi();

// how long the FX queue waits on the effect
const ABILITY_FX_DURATION = 1000;
// the sparks keep flying a little after the queue moves on
const ABILITY_FX_LIFETIME = 1300;
const SPARK_COUNT = 16;
const SPARK_COLORS = ['#fffbe6', '#ffe58a', '#ffd04d', '#ffb02e'];

const random = (min: number, max: number) => min + Math.random() * (max - min);

// sparks burst out of the card's edges, all around it, and drift up
const makeSparks = () =>
  Array.from({ length: SPARK_COUNT }, (_, index) => {
    const angle = (index / SPARK_COUNT) * Math.PI * 2 + random(-0.25, 0.25);
    const distance = random(30, 60);
    const color = SPARK_COLORS[index % SPARK_COLORS.length];
    return {
      '--x': `${50 + Math.cos(angle) * 46}%`,
      '--y': `${50 + Math.sin(angle) * 46}%`,
      '--dx': `calc(${Math.cos(angle) * distance} * var(--u))`,
      '--dy': `calc(${Math.sin(angle) * distance - random(12, 30)} * var(--u))`,
      '--size': `calc(${random(2.5, 4.5)} * var(--u))`,
      '--spin': `${random(-180, 180)}deg`,
      '--color': color,
      '--delay': `${random(60, 220)}ms`,
      '--duration': `${random(600, 950)}ms`
    };
  });

const fxAnchor = useTemplateRef('fxAnchor');
const reducedMotion = usePreferredReducedMotion();
const abilityFx = shallowRef<{
  id: number;
  sparks: ReturnType<typeof makeSparks>;
} | null>(null);
let abilityFxId = 0;
let abilityFxTimeout: ReturnType<typeof setTimeout> | undefined;
onUnmounted(() => clearTimeout(abilityFxTimeout));

const onAbilityUse = async (e: { card: string }) => {
  if (e.card !== cardId) return;

  // a new id restarts the effect when it triggers again while it still plays
  abilityFx.value = { id: ++abilityFxId, sparks: makeSparks() };
  clearTimeout(abilityFxTimeout);
  abilityFxTimeout = setTimeout(() => {
    abilityFx.value = null;
  }, ABILITY_FX_LIFETIME);

  if (reducedMotion.value !== 'reduce') {
    fxAnchor.value?.animate(
      [
        { scale: 1 },
        { scale: 1.12, offset: 0.12 },
        { scale: 0.96, offset: 0.32 },
        { scale: 1.02, offset: 0.55 },
        { scale: 1 }
      ],
      { duration: 700, easing: 'ease-out' }
    );
  }

  await waitFor(ABILITY_FX_DURATION);
};
useFxEvent(FX_EVENTS.ABILITY_BEFORE_USE, onAbilityUse);
useFxEvent(FX_EVENTS.CARD_EFFECT_TRIGGERED, onAbilityUse);

const myPlayer = useMyPlayer();
// what is in the discard and banish piles is public, even cards that got there without being revealed
const isInPublicPile = computed(
  () =>
    card.value.location === CARD_LOCATIONS.DISCARD_PILE ||
    card.value.location === CARD_LOCATIONS.BANISH_PILE
);
const isFaceDown = computed(
  () =>
    !card.value.isRevealed &&
    !isInPublicPile.value &&
    !card.value.player.equals(myPlayer.value)
);
const classes = computed(() => {
  return [
    card.value.keywords.map(kw => kw.toLowerCase()),
    {
      'can-tilt': canTilt,
      disabled:
        !card.value.canPlay && card.value.location === CARD_LOCATIONS.HAND,
      selected: ui.value.selectedCard?.equals(card.value),
      flipped: isFaceDown.value
    }
  ];
});

provideRichTextContext({
  card
});

const sprite = computed(() => {
  return sprites[card.value.art.sprite];
});

const isHovered = ref(false);
const hoverSound = useSoundEffect('card-hover', {
  volume: 0.35
});

const onMouseEnter = () => {
  isHovered.value = true;
  if (disableHoverSound) return;

  setTimeout(() => {
    if (isHovered.value) {
      hoverSound.value?.play();
    }
  }, 75);
};
const onMouseLeave = () => {
  isHovered.value = false;
};
</script>

<template>
  <div
    v-if="card"
    class="game-card-container"
    :data-game-card="card.id"
    :class="{
      'no-mana': !ui.displayedElements.mana
    }"
  >
    <CardActionsPopover
      :card-id="card.id"
      :is-interactive="isInteractive"
      :actions-offset="actionsOffset"
      :actions-align="actionsAlign"
      :actions-side="actionsSide"
      :use-portal="useActionsPortal"
      :portal-target="actionsPortalTarget"
      :show-action-empty-state="showActionEmptyState"
    >
      <div ref="fxAnchor" class="ability-fx-anchor">
        <Card
          v-if="variant === 'default'"
          :style="{ '--pixel-scale': pixelScale }"
          :is-animated="true"
          :id="card.id"
          :data-flip-id="`card_${card.id}`"
          :card="{
            id: card.id,
            art: overrides.art ?? card.art,
            name: overrides.name ?? card.name,
            description: overrides.description ?? card.description,
            kind: overrides.kind ?? card.kind,
            rarity: overrides.rarity ?? card.rarity,
            manaCost: overrides.manaCost ?? card.manaCost,
            baseManaCost: overrides.baseManaCost ?? card.baseManaCost,
            manaSupply: overrides.manaSupply ?? card.manaSupply,
            baseManaSupply: overrides.baseManaSupply ?? card.baseManaSupply,
            level: overrides.level ?? card.level,
            exp: overrides.exp ?? card.exp,
            hp: overrides.hp ?? card.maxHp,
            atk: overrides.atk ?? card.atk,
            durability: overrides.durability ?? card.durability,
            abilities: card.abilities
              .filter(ability => !ability.isHiddenOnCard)
              .map(a => formatAbilityText(a)),
            subKind: overrides.subKind ?? card.subKind,
            speed: overrides.speed ?? card.speed,
            commandment: overrides.commandment ?? card.commandment,
            faction: overrides.faction ?? card.faction
          }"
          :is-foil="card.isFoil"
          class="game-card big"
          :class="classes"
          :max-tilt-angle="0"
          :sprite="sprite"
          :animation-sequence="animationSequence"
          :card-skin-id="card.cardSkinId"
          @mouseenter="onMouseEnter"
          @mouseleave="onMouseLeave"
        />
        <SmallCard
          v-else-if="variant === 'small'"
          :style="{ '--pixel-scale': pixelScale }"
          :id="card.id"
          :data-flip-id="`card_${card.id}_small`"
          :card="{
            id: card.id,
            art: overrides.art ?? card.art,
            kind: overrides.kind ?? card.kind,
            atk: overrides.atk ?? card.atk,
            baseAtk: overrides.baseAtk ?? card.baseAtk,
            hp: overrides.hp ?? card.hp,
            baseMaxHp: overrides.baseMaxHp ?? card.baseMaxHp,
            maxHp: overrides.maxHp ?? card.maxHp,
            durability: overrides.durability ?? card.durability,
            commandment: overrides.commandment ?? card.commandment,
            baseCommandment: overrides.baseCommandment ?? card.baseCommandment
          }"
          class="game-card small"
          :class="classes"
          :show-stats="showStats"
          :is-foil="card.isFoil && !isFaceDown"
          :is-foil-dormant="card.isExhausted"
          :sprite="sprite"
          :animation-sequence="animationSequence"
          :sprite-scale="spriteScale"
          :repeat-animation="repeatAnimation"
          :card-skin-id="card.cardSkinId"
          @art-sequence-end="emit('artSequenceEnd', $event)"
        >
          <template #behind-art>
            <slot name="behind-art" />
          </template>
        </SmallCard>
        <div
          v-if="abilityFx"
          :key="`fx-${abilityFx.id}`"
          class="ability-fx"
          aria-hidden="true"
        >
          <!-- <div class="ability-rays" /> -->
          <div class="ability-glow" />
          <div class="ability-flash" />
          <div class="ability-shine" />
          <div class="ability-ring" />
          <div class="ability-ring" style="--delay: 140ms" />
          <span
            v-for="(spark, index) in abilityFx.sparks"
            :key="index"
            class="ability-spark"
            :style="spark"
          />
        </div>
      </div>
      <!-- <div class="damage" v-if="damageTaken > 0">
        {{ damageTaken }}
      </div> -->
      <!-- <p v-if="!card.canPlay && showDisabledMessage" class="disabled-message">
        {{ card.unplayableReason ?? 'You cannot play this card right now.' }}
      </p> -->
    </CardActionsPopover>
  </div>
</template>

<style scoped lang="postcss">
/* @keyframes card-glow {
  0%,
  80%,
  100% {
    box-shadow: 0 0 10px hsl(var(--glow-hsl) / 0.25);
  }
  40% {
    box-shadow: 0 0 30px hsl(var(--glow-hsl) / 0.75);
  }
} */

/* .highlighted::after {
  content: '';
  position: absolute;
  inset: 0;
  --glow-hsl: var(--cyan-4-hsl);
  animation: card-glow 2.5s infinite;
  } */

.selected {
  box-shadow: 0 0 0.5rem hsl(200 100% 50% / 0.75);
}
@keyframes card-damage-taken {
  0% {
    opacity: 0;
    transform: scale(5);
  }
  30%,
  75% {
    opacity: 1;
    transform: scale(1);
  }
  100% {
    opacity: 0;
    transform: translateY(-5rem);
  }
}

.game-card-container {
  position: relative;

  &.no-mana :deep(:is(.mana-cost, .supply)) {
    display: none;
  }
}

.game-card {
  transition:
    filter 0.3s var(--ease-2),
    transform 0.3s var(--ease-2),
    rotate 0.3s var(--ease-2);
  position: relative;

  &.exhausted {
    filter: grayscale(0.25) brightness(0.8);
    &.can-tilt {
      rotate: 5deg;
    }
  }
  &.targetable {
    &::after {
      content: '';
      position: absolute;
      inset: 0;
      background-color: hsl(200 100% 50% / 0.25);
    }
  }
  &.small.flipped {
    transform: rotateY(180deg);
  }
}

@keyframes card-attack {
  to {
    transform: rotateY(1turn);
  }
}

.is-attacking {
  animation: card-attack 0.2s var(--ease-in-2) forwards;
}

@keyframes horizontal-shaking {
  0% {
    transform: translateX(0);
  }
  16%,
  48%,
  80% {
    transform: translateX(10px);
  }
  32%,
  64% {
    transform: translateX(-10px);
  }
  100% {
    transform: translateX(0);
  }
}
.is-taking-damage {
  animation: horizontal-shaking 0.5s linear forwards;

  &::after {
    content: '';
    position: absolute;
    inset: 0;
    background-color: hsl(0 100% 60% / 0.65);
    mix-blend-mode: overlay;
    pointer-events: none;
  }
}
.damage {
  z-index: 1;
  position: absolute;
  inset: 0;
  pointer-events: none;
  display: grid;
  place-items: center;
  font-size: var(--font-size-8);
  font-weight: var(--font-weight-9);
  color: var(--red-9);
  -webkit-text-stroke: 8px black;
  paint-order: stroke fill;
  animation: card-damage-taken 1s linear forwards;
}

/* When a card's effect triggers: the card pops, flashes and is swept by light,
   rings and sparks burst out of it, over rays turning behind it. */
.ability-fx-anchor {
  position: relative;
  width: fit-content;
  --ability-core: hsl(280 100% 88%);
  --ability-gold: hsl(44 100% 64%);
  --ability-amber: hsl(32 100% 54%);
}

.ability-fx {
  position: absolute;
  inset: 0;
  pointer-events: none;
  /* the effect's sizes follow the card's width, from the small board card to the big one */
  container-type: inline-size;
  /* small cards, like the ones on the board, still get an effect that can be seen */
  --u: max(1.6px, 1cqw);

  > * {
    position: absolute;
  }
}

.ability-glow {
  inset: 0;
  animation: ability-glow 1s ease-out forwards;
}

@keyframes ability-glow {
  0% {
    box-shadow:
      0 0 0 0 hsl(44 100% 64% / 0),
      0 0 0 0 hsl(32 100% 54% / 0),
      inset 0 0 0 0 hsl(50 100% 92% / 0);
  }
  12% {
    box-shadow:
      0 0 calc(6 * var(--u)) calc(2 * var(--u)) var(--ability-gold),
      0 0 calc(18 * var(--u)) calc(6 * var(--u)) hsl(32 100% 54% / 0.6),
      inset 0 0 calc(8 * var(--u)) calc(1 * var(--u)) var(--ability-core);
  }
  100% {
    box-shadow:
      0 0 calc(10 * var(--u)) 0 hsl(44 100% 64% / 0),
      0 0 calc(24 * var(--u)) calc(6 * var(--u)) hsl(32 100% 54% / 0),
      inset 0 0 0 0 hsl(50 100% 92% / 0);
  }
}

.ability-flash {
  inset: 0;
  background: radial-gradient(
    ellipse at center,
    hsl(50 100% 96% / 0.95),
    hsl(44 100% 64% / 0.55) 55%,
    hsl(32 100% 54% / 0.2) 100%
  );
  mix-blend-mode: screen;
  animation: ability-flash 0.5s ease-out forwards;
}

@keyframes ability-flash {
  0% {
    opacity: 0;
  }
  10% {
    opacity: 1;
  }
  100% {
    opacity: 0;
  }
}

.ability-shine {
  inset: 0;
  overflow: hidden;

  &::before {
    content: '';
    position: absolute;
    inset: -10% 0;
    background: linear-gradient(
      105deg,
      transparent 30%,
      hsl(50 100% 92% / 0.9) 48%,
      white 50%,
      hsl(50 100% 92% / 0.9) 52%,
      transparent 70%
    );
    mix-blend-mode: screen;
    animation: ability-shine 0.55s 0.1s cubic-bezier(0.4, 0, 0.2, 1) both;
  }
}

@keyframes ability-shine {
  from {
    translate: -110% 0;
  }
  to {
    translate: 110% 0;
  }
}

.ability-ring {
  inset: 0;
  border: calc(1.5 * var(--u)) solid var(--ability-gold);
  box-shadow:
    0 0 calc(4 * var(--u)) var(--ability-amber),
    inset 0 0 calc(4 * var(--u)) var(--ability-amber);
  animation: ability-ring 0.75s var(--delay, 0ms)
    cubic-bezier(0.15, 0.8, 0.3, 1) both;
}

@keyframes ability-ring {
  0% {
    opacity: 1;
    transform: scale(0.96);
  }
  100% {
    opacity: 0;
    transform: scale(1.6);
    border-width: calc(0.3 * var(--u));
  }
}

.ability-spark {
  top: var(--y);
  left: var(--x);
  width: var(--size);
  height: var(--size);
  margin: calc(var(--size) / -2) 0 0 calc(var(--size) / -2);
  background: var(--color);
  box-shadow: 0 0 calc(var(--size) * 1.5) var(--color);
  opacity: 0;
  animation: ability-spark var(--duration) var(--delay)
    cubic-bezier(0.2, 0.7, 0.4, 1) forwards;
}

@keyframes ability-spark {
  0% {
    opacity: 0;
    transform: translate(0, 0) scale(1.2);
  }
  15% {
    opacity: 1;
  }
  100% {
    opacity: 0;
    transform: translate(var(--dx), var(--dy)) rotate(var(--spin)) scale(0.3);
  }
}

@media (prefers-reduced-motion: reduce) {
  .ability-rays,
  .ability-shine,
  .ability-ring,
  .ability-spark {
    display: none;
  }
}

.disabled-message {
  position: absolute;
  bottom: 50%;
  left: 50%;
  transform: translateX(-50%);
  background: hsl(0 0% 0% / 0.65);
  color: hsl(0 0% 100% / 0.9);
  font-size: var(--font-size-0);
  padding: var(--size-1) var(--size-2);
  border-radius: var(--radius-pill);
  width: max-content;
  max-width: 80%;
  text-align: center;
  pointer-events: none;
  font-style: italic;
}
</style>
