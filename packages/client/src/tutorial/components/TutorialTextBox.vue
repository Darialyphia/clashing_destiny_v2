<script setup lang="ts">
import { useWindowSize } from '@vueuse/core';
import FancyButton from '@/ui/components/FancyButton.vue';
import CardSpriteThumb from '@/matchmaking/components/CardSpriteThumb.vue';
import {
  useIsCurrentTextBoxHidden,
  useTutorial
} from '../../pages/client/tutorial/useTutorial';
import {
  useFloating,
  shift,
  flip,
  offset,
  arrow,
  autoUpdate,
  type Middleware,
  type VirtualElement
} from '@floating-ui/vue';
import type { TutorialTextBoxAnchor } from '@game/engine/src/tutorial/v2/tutorial';
import { cardOnBoardElement } from '../tutorial-utils';

type ScreenAnchor = Extract<TutorialTextBoxAnchor, { type: 'screen' }>;
type PointingAnchor = Exclude<TutorialTextBoxAnchor, ScreenAnchor>;

const { currentStepTextBox, next, tutorial } = useTutorial();

const textBox = ref<HTMLElement | null>(null);
const arrowElement = ref<HTMLElement | null>(null);

const { width: viewportWidth, height: viewportHeight } = useWindowSize();

const anchor = computed(() => currentStepTextBox.value?.anchor ?? null);

// card and element anchors are speech bubbles pointing at something on the page
const pointingAnchor = computed<PointingAnchor | null>(() =>
  anchor.value && anchor.value.type !== 'screen' ? anchor.value : null
);
const isPointing = computed(() => !!pointingAnchor.value);

const toPx = (value: string, viewportSize: number) =>
  value.endsWith('%')
    ? (parseFloat(value) / 100) * viewportSize
    : parseFloat(value);

const getScreenPoint = (screenAnchor: ScreenAnchor) => {
  const { left, right, top, bottom } = screenAnchor;
  const x = left
    ? toPx(left, viewportWidth.value)
    : right
      ? viewportWidth.value - toPx(right, viewportWidth.value)
      : 0;
  const y = top
    ? toPx(top, viewportHeight.value)
    : bottom
      ? viewportHeight.value - toPx(bottom, viewportHeight.value)
      : 0;
  return { x, y };
};

const pointRect = ({ x, y }: { x: number; y: number }) => ({
  width: 0,
  height: 0,
  x,
  y,
  top: y,
  left: x,
  right: x,
  bottom: y
});

// The pointed element is looked up again every time the box is placed:
// a card is found by id, so the box follows it when the board draws it on another space,
// and it still works after a retry, when the card objects of the previous game are stale.
const getPointedElement = (): HTMLElement | null => {
  const current = pointingAnchor.value;
  if (!current) return null;
  const ctx = tutorial.value.ctx;
  if (current.type === 'element') return current.element(ctx) ?? null;
  const card = current.card(ctx);
  return card ? cardOnBoardElement(ctx, card) : null;
};

const reference = computed<VirtualElement | null>(() => {
  const current = anchor.value;
  if (!current) return null;
  if (current.type === 'screen') {
    return { getBoundingClientRect: () => pointRect(getScreenPoint(current)) };
  }
  return {
    getBoundingClientRect: () =>
      getPointedElement()?.getBoundingClientRect() ??
      pointRect({ x: viewportWidth.value / 2, y: viewportHeight.value / 2 })
  };
});

// tells the template when the pointed element is not on the page, so the box waits for it instead of floating in the middle
const pointedElementFound: Middleware = {
  name: 'pointedElementFound',
  fn: () => ({ data: { isFound: !!getPointedElement() } })
};

const placement = computed(() => pointingAnchor.value?.placement ?? 'top');

const middleware = computed<Middleware[]>(() =>
  isPointing.value
    ? [
        offset(14),
        flip({ padding: 16 }),
        shift({ padding: 16 }),
        arrow({ element: arrowElement, padding: 12 }),
        pointedElementFound
      ]
    : [shift({ padding: 16 })]
);

const {
  floatingStyles,
  middlewareData,
  placement: finalPlacement
} = useFloating(reference, textBox, {
  strategy: 'fixed',
  placement,
  middleware,
  // pointing boxes are placed again on every frame: the card can move or be animated
  whileElementsMounted: (referenceElement, floatingElement, update) =>
    autoUpdate(referenceElement, floatingElement, update, {
      animationFrame: isPointing.value
    })
});

const isWaitingForPointedElement = computed(
  () =>
    isPointing.value &&
    middlewareData.value.pointedElementFound?.isFound !== true
);

const ARROW_SIDES = {
  top: 'bottom',
  right: 'left',
  bottom: 'top',
  left: 'right'
} as const;

const arrowStyles = computed(() => {
  const data = middlewareData.value.arrow;
  const side = finalPlacement.value.split('-')[0] as keyof typeof ARROW_SIDES;
  return {
    left: data?.x != null ? `${data.x}px` : '',
    top: data?.y != null ? `${data.y}px` : '',
    [ARROW_SIDES[side]]: 'calc(var(--arrow-size) / -2)'
  };
});

const portrait = computed(() => {
  const blueprintId = currentStepTextBox.value?.speaker?.portrait;
  if (!blueprintId) return null;
  return tutorial.value.ctx.game.cardPool[blueprintId] ?? null;
});

const shouldHide = useIsCurrentTextBoxHidden();
</script>

<template>
  <div class="text-box-container">
    <div
      v-if="currentStepTextBox && !shouldHide"
      ref="textBox"
      class="text-box"
      :class="{ 'is-waiting': isWaitingForPointedElement }"
      :key="currentStepTextBox.text"
      :style="floatingStyles"
    >
      <div
        v-if="isPointing"
        ref="arrowElement"
        class="arrow"
        :style="arrowStyles"
      />
      <div class="surface bubble">
        <header class="speaker">
          <CardSpriteThumb
            v-if="portrait"
            class="portrait"
            :blueprint="portrait"
            :size="56"
          />
          <span class="speaker-name">
            {{ currentStepTextBox.speaker?.name ?? currentStepTextBox.rule }}
          </span>
        </header>
        <div v-html="currentStepTextBox.text" />
        <FancyButton
          v-if="currentStepTextBox.canManuallyAdvance"
          text="Next"
          class="mt-4 ml-auto"
          @click="next"
        />
      </div>
    </div>
  </div>
</template>

<style scoped lang="postcss">
.text-box-container {
  /* above modals (z-index 1 and 2), so text boxes can explain a choice while it is on screen */
  z-index: 3;
  top: 0;
  left: 0;
  width: 100vw;
  position: fixed;
  height: 100dvh;
  aspect-ratio: 16 / 9;
  pointer-events: none;
}

.text-box {
  --arrow-size: 18px;
  /* the colors of the .surface border image, for the parts drawn outside it */
  --bubble-fill: rgb(32 26 41);
  --bubble-border: rgb(175 125 72);
  --bubble-outline: rgb(9 13 24);
  pointer-events: auto;
  position: absolute;
  box-sizing: border-box;
  max-width: min(var(--size-xs), calc(100vw - 2 * var(--size-4)));
  font-size: var(--font-size-3);
  color: white;
  transition:
    filter 0.4s var(--ease-2),
    opacity 0.2s var(--ease-2);
  @starting-style {
    filter: brightness(1.25);
  }

  &.is-waiting {
    opacity: 0;
    pointer-events: none;
  }

  :global(b) {
    color: var(--primary);
  }
}

.bubble {
  position: relative;
  box-sizing: border-box;
  max-height: calc(100dvh - 2 * var(--size-4));
  overflow-y: auto;
  padding-inline: var(--size-8);
  > div {
    text-wrap: pretty;
  }
}

/* drawn under the bubble, which hides its inner half: only the tip shows, with the surface's colors */
.arrow {
  position: absolute;
  width: var(--arrow-size);
  height: var(--arrow-size);
  rotate: 45deg;
  background: var(--bubble-fill);
  border: solid 2px var(--bubble-border);
  outline: solid 2px var(--bubble-outline);
}

.speaker {
  display: flex;
  align-items: center;
  gap: var(--size-2);
  margin-bottom: var(--size-2);
}

.portrait {
  flex-shrink: 0;
  border: solid 2px var(--bubble-border);
  background: var(--bubble-outline);
}

.speaker-name {
  font-weight: var(--font-weight-7);
  color: var(--primary);
}
</style>
