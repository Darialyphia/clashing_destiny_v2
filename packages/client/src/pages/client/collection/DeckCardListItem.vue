<script setup lang="ts">
import {
  HoverCardRoot,
  HoverCardTrigger,
  HoverCardPortal,
  HoverCardContent
} from 'reka-ui';
import BlueprintCard from '@/card/components/BlueprintCard.vue';
import { sprites } from '@/assets';
import type { CardBlueprint } from '@game/engine/src/card/card-blueprint';
import type { DeckBuilderCardMeta } from '@/card/deck-builder.model';
import { useCardTilt } from '@/card/composables/useCardtilt';
import { useCollectionPage, type DeckChange } from './useCollectionPage';
import { useDeckCardDrag } from './useDeckCardDrag';
import FoilEffectButton from './FoilEffectButton.vue';
import { useMyFoilEffects } from '@/card/composables/useMyFoilEffects';
import FoilSheen from '@/card/components/foil/FoilSheen.vue';
import FoilOil from '@/card/components/foil/FoilOil.vue';
import FoilEmboss from '@/card/components/foil/FoilEmboss.vue';
import FoilStarfield from '@/card/components/foil/FoilStarfield.vue';
import CardGlare from '@/card/components/CardGlare.vue';
import { match } from 'ts-pattern';
import { CARD_KINDS } from '@game/engine/src/card/card.enums';
import { ANIMATIONS_NAMES } from '@game/engine/src/game/game.enums';
import { useSprite } from '@/shared/composables/useSprite';

const { card } = defineProps<{
  card: {
    blueprint: CardBlueprint;
    copies: number;
    blueprintId: string;
    meta: DeckBuilderCardMeta;
  };
}>();

const {
  removeCardFromDeck,
  deckFactionId,
  lastDeckChange,
  deckEditorOptions,
  getFoilEffectId,
  foilEffectCardId,
  cardSkinId
} = useCollectionPage();

const { hasBoughtFoilEffects } = useMyFoilEffects();
const foilEffectId = computed(() => getFoilEffectId(card.meta.cardId));

const { dragged, onPointerdown } = useDeckCardDrag();
const isDragged = computed(
  () =>
    dragged.value?.source === 'deck' &&
    dragged.value.card.cardId === card.meta.cardId
);

const isPreviewOpened = ref(false);

// a new id for every change, so that the animation restarts when the same card changes again
const feedback = ref<{ id: number; type: DeckChange['type'] } | null>(null);
let nextFeedbackId = 0;
watch(
  lastDeckChange,
  change => {
    if (!change) return;
    const isSameCard = deckEditorOptions.value.collapseFoil
      ? change.blueprintId === card.blueprintId
      : change.cardId === card.meta.cardId;
    if (!isSameCard) return;
    feedback.value = { id: nextFeedbackId++, type: change.type };
  },
  { immediate: true }
);

const root = useTemplateRef('root');
const { pointerStyle, onMousemove, onMouseleave, onMouseEnter } = useCardTilt(
  root,
  {
    maxAngle: 15,
    isEnabled: ref(true)
  }
);

const animationSequence = computed(() => {
  return match(card.blueprint.kind)
    .with(CARD_KINDS.MINION, () => [ANIMATIONS_NAMES.BREATHING])
    .with(
      CARD_KINDS.SPELL,
      CARD_KINDS.ARTIFACT,
      CARD_KINDS.SECRET,
      CARD_KINDS.LOCATION,
      () => [ANIMATIONS_NAMES.DEFAULT]
    )
    .exhaustive();
});

const sprite = computed(() => {
  return sprites[`cards/${card.blueprint.art.default.sprite}`];
});

const { activeFrameRect, bgPosition, imageBg } = useSprite({
  animationSequence,
  sprite,
  kind: computed(() => card.blueprint.kind),
  scale: 1,
  scalePositionByPixelScale: true,
  animated: false
});
</script>

<template>
  <HoverCardRoot
    :open="isPreviewOpened && !dragged"
    :open-delay="100"
    :close-delay="0"
    @update:open="isPreviewOpened = $event"
  >
    <HoverCardTrigger as-child>
      <div
        ref="root"
        :class="[
          card.blueprint.kind.toLocaleLowerCase(),
          { dragged: isDragged }
        ]"
        class="deck-item"
        @click="removeCardFromDeck(card.meta.cardId)"
        @pointerdown="
          onPointerdown($event, {
            card: {
              blueprint: card.blueprint,
              cardId: card.meta.cardId,
              isFoil: card.meta.isFoil
            },
            source: 'deck',
            element: root,
            canDrag: true
          })
        "
        @dragstart.prevent
        @mousemove="onMousemove"
        @mouseenter="onMouseEnter"
        @mouseleave="onMouseleave"
      >
        <div
          v-if="sprite"
          class="art"
          :class="[card.blueprint.kind.toLocaleLowerCase()]"
          :style="{
            '--bg-position': bgPosition,
            '--width': `${activeFrameRect.width}px`,
            '--height': `${activeFrameRect.height}px`,
            '--background-width': `calc(${sprite.sheetSize.w}px * var(--pixel-scale))`,
            '--background-height': `calc(${sprite.sheetSize.h}px * var(--pixel-scale))`
          }"
        >
          <div class="sprite" />
        </div>
        <template v-if="card.meta.isFoil">
          <FoilStarfield v-if="card.blueprint.art.default.foil.starField" />
          <FoilSheen v-if="card.blueprint.art.default.foil.sheen" />
          <FoilOil v-if="card.blueprint.art.default.foil.oil" />
          <FoilEmboss v-if="card.blueprint.art.default.foil.emboss" />
        </template>
        <div class="mana-cost" v-if="'manaCost' in card.blueprint">
          {{ card.blueprint.manaCost }}
        </div>
        <span class="card-name">
          <template v-if="'copies' in card">X {{ card.copies }}</template>
          {{ card.blueprint.name }}
        </span>

        <!-- pointless while the player only has the default effect -->
        <FoilEffectButton
          v-if="card.meta.isFoil && hasBoughtFoilEffects"
          class="foil-effect"
          :class="{ 'is-inherited': !card.meta.foilEffectId }"
          :effect-id="foilEffectId"
          @click.stop="foilEffectCardId = card.meta.cardId"
        />

        <CardGlare />

        <div
          v-if="feedback"
          :key="feedback.id"
          class="feedback"
          :class="feedback.type"
          @animationend.self="feedback = null"
        >
          <span>{{ feedback.type === 'added' ? '+1' : '-1' }}</span>
        </div>
      </div>
    </HoverCardTrigger>
    <HoverCardPortal>
      <HoverCardContent side="left" :side-offset="10">
        <BlueprintCard
          :blueprint="card.blueprint"
          :deck-faction-id="deckFactionId"
          style="--pixel-scale: 2"
          :is-foil="card.meta.isFoil"
          :foil-effect-id="foilEffectId"
          :card-skin-id="cardSkinId"
        />
      </HoverCardContent>
    </HoverCardPortal>
  </HoverCardRoot>
</template>

<style scoped lang="postcss">
.deck-item {
  --foil-animated-toggle: ;
  --glare-x: calc(1px * v-bind('pointerStyle?.glareX'));
  --glare-y: calc(1px * v-bind('pointerStyle?.glareY'));
  position: relative;
  display: flex;
  gap: var(--size-2);
  align-items: center;
  border: solid var(--border-size-1) #73473a;
  border-top-color: #af7d48;
  border-left-color: #af7d48;
  padding: calc(var(--size-2) + var(--size-1)) var(--size-3);
  cursor: url('@/assets/ui/cursor-hover.png'), auto;
  background-image: linear-gradient(to right, #2b2136 25%, transparent);
  background-repeat: no-repeat;
  background-position:
    center center,
    calc(100% + 40px) -35px;
  background-size: cover, calc(2px * 96);
  overflow: hidden;
  margin-block: var(--size-1);
  /* on touch devices, swiping vertically scrolls the list and swiping sideways drags the card */
  touch-action: pan-y;

  &.dragged {
    opacity: 0.4;
  }

  @screen lt-lg {
    padding-left: var(--size-1);
  }
}

.foil-effect {
  position: relative;
  z-index: 1;
  margin-left: auto;
  /* only the cards that differ from the deck show theirs all the time */
  @media (hover: hover) {
    .deck-item:not(:hover) &.is-inherited:not(:focus-visible) {
      opacity: 0;
    }
  }
}

@keyframes deck-item-flash {
  from {
    opacity: 1;
  }
  to {
    opacity: 0;
  }
}

@keyframes deck-item-count {
  from {
    transform: translateY(60%);
  }
  30% {
    transform: translateY(0);
  }
}

.feedback {
  --feedback-color: var(--yellow-5);
  position: absolute;
  inset: 0;
  z-index: 2;
  display: flex;
  align-items: center;
  justify-content: flex-end;
  padding-inline: var(--size-3);
  pointer-events: none;
  background: linear-gradient(to right, transparent, var(--feedback-color));
  box-shadow: inset 0 0 0 2px var(--feedback-color);
  animation: deck-item-flash 0.7s var(--ease-in-2) forwards;

  &.removed {
    --feedback-color: var(--red-7);
  }

  > span {
    font-size: var(--font-size-3);
    font-weight: var(--font-weight-8);
    -webkit-text-stroke: 4px black;
    paint-order: stroke fill;
    animation: deck-item-count 0.7s var(--ease-out-3);
    @media (prefers-reduced-motion: reduce) {
      animation: none;
    }
  }
}

.mana-cost {
  background: url(@/assets/ui/card/v3/mana-cost.png) no-repeat center center;
  background-size: contain;
  font-size: var(--size-3);
  font-weight: var(--font-weight-5);
  width: 29px;
  aspect-ratio: 1;
  display: grid;
  place-content: center;
  -webkit-text-stroke: 4px black;
  paint-order: stroke fill;
  padding-right: 1px;
  flex-shrink: 0;
}

.exp-cost {
  background: url(@/assets/ui/card/exp-cost.png) no-repeat center center;
  background-size: contain;
  font-size: var(--size-3);
  font-weight: var(--font-weight-5);
  width: 24px;
  aspect-ratio: 1;
  display: grid;
  place-content: center;
  -webkit-text-stroke: 4px black;
  paint-order: stroke fill;
  padding-right: 1px;
}

.card-name {
  text-overflow: ellipsis;
  overflow: hidden;
  white-space: nowrap;
  -webkit-text-stroke: 4px black;
  paint-order: stroke fill;
  font-weight: var(--font-weight-6);
  position: relative;
  z-index: 1;
}

.art {
  position: absolute;
  width: calc(var(--pixel-scale) * var(--width));
  height: calc(var(--pixel-scale) * var(--height));
  right: 0;
  pointer-events: none;
  translate: 0 -20px;
  scale: -1 1;
  opacity: 0.75;
  .spell &,
  .artifact & {
    translate: 0 0;
  }
  .minion & {
    translate: 25% -20px;
  }
  .location & {
    translate: 25px 0px;
  }

  @screen lt-lg {
    opacity: 0.5;
  }
}

.sprite {
  position: absolute;
  inset: 0;
  background: v-bind(imageBg);
  background-position: var(--bg-position);
  background-repeat: no-repeat;
  background-size: var(--background-width) var(--background-height);
  pointer-events: none;
}
</style>
