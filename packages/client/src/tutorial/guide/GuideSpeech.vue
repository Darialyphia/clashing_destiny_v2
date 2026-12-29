<script setup lang="ts">
import {
  arrow,
  autoUpdate,
  offset,
  shift,
  useFloating,
  type VirtualElement
} from '@floating-ui/vue';
import { assets } from '@/assets';
import { useBattleStage } from '@/game/battle/useBattleStage';
import { useHiddenParts } from '@/game/battle/useHiddenParts';
import CardSpriteThumb from '@/matchmaking/components/CardSpriteThumb.vue';
import { useTutorial } from '@/pages/client/tutorial/useTutorial';
import { cardOnBoardElement } from '../tutorial-utils';
import { keepClear } from './keepClear';
import { useGuide, useTrackedBox } from './useGuide';

const { isSingle } = defineProps<{ isSingle: boolean }>();

/**
 * What the characters of a mission say. A card of the board speaks through a bubble that follows it,
 * and leaves what the step is about in sight. The others speak from next to the battlefield when there is
 * a single one, otherwise from the corner of the player they are with, clear of the board.
 */
const { client, currentStepTextBox, tutorial, next } = useTutorial();
const { unit, isPhone } = useBattleStage();
const { isAside, findGestureEnd } = useGuide();
const hidden = useHiddenParts();

const text = computed(() => currentStepTextBox.value);
const pointed = (): HTMLElement | null => {
  const anchor = text.value?.anchor;
  if (!anchor || anchor.type === 'screen') return null;
  // looked up every time: the board draws the card again when it moves, and a retry makes another one
  const { ctx } = tutorial.value;
  if (anchor.type === 'element') return anchor.element(ctx) ?? null;
  const card = anchor.card(ctx);
  return card ? cardOnBoardElement(ctx, card) : null;
};

// --- who speaks
const AVATARS: Record<string, string> = { 'kaleos-xaan': 'kaleos' };
const THUMB = 56;
/** Nobody says a rule: it stands on its own, next to what the characters say. */
const isRule = computed(() => !!text.value?.rule);
const speaker = computed(() => {
  const { name, portrait = '' } = text.value!.speaker ?? {
    name: text.value!.rule!
  };
  const avatar = AVATARS[portrait];
  return {
    name,
    side: avatar ? 'theirs' : 'mine',
    avatar: avatar && assets[`avatars/${avatar}`].path,
    blueprint: tutorial.value.ctx.game.cardPool[portrait]
  };
});
const corner = computed(() =>
  text.value?.anchor.type === 'screen' ? speaker.value.side : null
);

/** as close to the action as it can: phones have no room there */
const isBeside = computed(() => isSingle && !isPhone.value && !!corner.value);

// --- a bubble, next to what it points at
const bubble = useTemplateRef<HTMLElement>('bubble');
const tip = useTemplateRef<HTMLElement>('tip');
const reference = computed<VirtualElement | null>(() =>
  !text.value || corner.value
    ? null
    : {
        getBoundingClientRect: () =>
          pointed()?.getBoundingClientRect() ?? new DOMRect()
      }
);
const placement = computed(() => {
  const anchor = text.value?.anchor;
  if (!anchor || anchor.type === 'screen') return 'top';
  const side = anchor.placement ?? 'top';
  // what is on the right of a phone reaches its top, where there is no room above
  const isInRail = isPhone.value && !!pointed()?.closest('.rail');
  return isInRail ? 'left' : side;
});
/** The player can have put them anywhere: a mission can't know which side of the speaker is free. */
const needed = [
  useTrackedBox(() => findGestureEnd('from')),
  useTrackedBox(() => findGestureEnd('to')),
  useTrackedBox(() => client.value.ui.highlightedElement)
];
const {
  floatingStyles,
  middlewareData,
  placement: finalPlacement
} = useFloating(reference, bubble, {
  strategy: 'absolute',
  placement,
  middleware: computed(() => {
    const padding = 8 * unit.value;
    return [
      offset(14 * unit.value * (isPhone.value ? 0.6 : 1)),
      shift({ padding }),
      keepClear(
        needed.flatMap(box => box.value ?? []),
        padding
      ),
      arrow({ element: tip, padding: 14 * unit.value }),
      {
        name: 'pointed',
        fn: () => ({ data: { isThere: !!pointed() } })
      }
    ];
  }),
  whileElementsMounted: (referenceElement, floating, update) =>
    autoUpdate(referenceElement, floating, update, { animationFrame: true })
});
/** it waits for what it points at */
const isWaiting = computed(
  () => !corner.value && !middlewareData.value.pointed?.isThere
);
const SIDES = { top: 'bottom', right: 'left', bottom: 'top', left: 'right' };
const tipStyle = computed(() => {
  const { x, y } = middlewareData.value.arrow ?? {};
  const side = finalPlacement.value.split('-')[0] as keyof typeof SIDES;
  return {
    left: x === undefined ? '' : `${x}px`,
    top: y === undefined ? '' : `${y}px`,
    [SIDES[side]]: 'calc(var(--tip) / -2)'
  };
});

// --- on to the next one
/** In milliseconds: a second tap isn't for a text that nobody had the time to read. */
const MIN_READING = 350;
let shownAt = 0;
watch(
  () => text.value?.text,
  () => (shownAt = performance.now()),
  { immediate: true }
);
const advance = () => {
  if (!text.value?.canManuallyAdvance) return;
  if (performance.now() - shownAt < MIN_READING) return;
  next();
};
</script>

<template>
  <Transition name="speech">
    <!-- a tap on the text is as good as one on its button -->
    <section
      v-if="text && !isAside"
      :key="text.text"
      ref="bubble"
      class="text-box"
      :class="[
        corner ? `is-corner ${corner}` : 'is-bubble',
        {
          'is-waiting': isWaiting,
          'can-advance': text.canManuallyAdvance,
          'is-rule': isRule,
          'is-beside': isBeside,
          'has-funds': !hidden.has('funds')
        }
      ]"
      :style="corner ? undefined : floatingStyles"
      role="status"
      data-keeps-hand
      @click="advance"
    >
      <i v-if="!corner" ref="tip" class="tip" :style="tipStyle" />
      <div class="plaque px-cut panel" :class="speaker.side">
        <header>
          <i v-if="isRule" class="mark" aria-hidden="true" />
          <img v-if="speaker.avatar" :src="speaker.avatar" alt="" />
          <span
            v-if="speaker.blueprint"
            class="portrait"
            :style="{ '--unit': unit, '--thumb': THUMB }"
          >
            <CardSpriteThumb :blueprint="speaker.blueprint" :size="THUMB" />
          </span>
          <strong>{{ speaker.name }}</strong>
        </header>
        <!-- eslint-disable-next-line vue/no-v-html -->
        <p v-html="text.text" />
        <button v-if="text.canManuallyAdvance" class="btn is-main px-cut">
          Next
        </button>
      </div>
    </section>
  </Transition>
</template>

<style scoped lang="postcss">
.text-box {
  --portrait: 50;
  --tip: calc(var(--u) * 20);
  position: absolute;
  /* over the choices, that it can explain */
  z-index: 32;
  width: max-content;
  max-width: calc(var(--u) * 400);
  font-size: calc(var(--u) * 21);
  line-height: 1.32;
  color: var(--bone);
  /* whatever it covers can still be used, unless it waits for a tap itself */
  pointer-events: none;
  &.can-advance {
    pointer-events: auto;
    cursor: pointer;
  }
  &.is-waiting {
    opacity: 0;
    pointer-events: none;
  }
  .is-phone & {
    --portrait: 26;
    --tip: calc(var(--u) * 11);
    max-width: calc(var(--u) * 190);
    font-size: calc(var(--u) * 12);
    line-height: 1.28;
  }
}
/* over what is known of that player, or next to it when there is room */
.is-corner {
  left: calc(var(--safe-left) + var(--u) * 24);
  &.mine {
    bottom: calc(var(--u) * 136);
  }
  &.theirs {
    top: calc(var(--u) * 132);
  }
  /* the other corners are for the hand */
  .is-phone & {
    left: calc(var(--safe-left) + var(--u) * 5);
    top: calc(var(--u) * 5);
    bottom: auto;
    width: calc(var(--u) * 190);
  }
}
.is-corner.is-beside {
  --width: 440;
  /* from the middle of the screen to the side of the battlefield */
  --away: 341;
  left: max(
    var(--safe-left) + var(--u) * 24,
    50% - var(--u) * (var(--away) + var(--width))
  );
  width: calc(var(--u) * var(--width));
  max-width: none;
  font-size: calc(var(--u) * 23);
  /* the mana is there */
  &.has-funds {
    --away: 492;
  }
  /* between the two bases, which are wider than the battlefield */
  &.mine {
    bottom: calc(100% - var(--u) * 668);
  }
  &.theirs {
    top: calc(var(--u) * 188);
  }
}
.panel {
  display: grid;
  gap: 0.45em;
  padding: 0.9em 1.1em;
  &.theirs {
    --trim: #ff9d86;
    --trim-deep: #9c3b3b;
  }
  .is-phone & {
    gap: 0.3em;
    padding: 0.6em 0.8em;
  }
}
header {
  display: flex;
  align-items: center;
  gap: 0.5em;
  img,
  .portrait {
    flex-shrink: 0;
    width: calc(var(--u) * var(--portrait));
    height: calc(var(--u) * var(--portrait));
    object-fit: contain;
  }
  .portrait {
    overflow: clip;
    background: #0d0a11;
    box-shadow: inset 0 0 0 calc(var(--step) * 0.5) var(--bronze);
    > * {
      transform-origin: 0 0;
      transform: scale(calc(var(--portrait) * var(--unit) / var(--thumb)));
    }
  }
}
strong {
  font: 700 1.25em / 1 var(--display);
  color: var(--gold);
  .theirs & {
    color: #ffb7a3;
  }
}
p {
  margin: 0;
  font-size: inherit;
  text-wrap: pretty;
  :deep(b) {
    color: #ffd76e;
  }
}
.btn {
  justify-self: end;
  height: 2.1em;
  font-size: 0.95em;
}
/* a rule of the game: a page of the rules rather than someone speaking */
.is-rule .panel {
  --trim: #a9cdf0;
  --trim-deep: #41608a;
  background: #131c2bf5;
}
.is-rule strong {
  color: #cfe6ff;
}
.mark {
  width: 0.55em;
  height: 0.55em;
  margin-inline: 0.2em 0.1em;
  rotate: 45deg;
  background: #a9cdf0;
}
/* its other half is under the panel */
.tip {
  position: absolute;
  width: var(--tip);
  height: var(--tip);
  rotate: 45deg;
  background: var(--gold);
}

.speech-enter-active {
  transition:
    opacity 0.18s ease,
    scale 0.26s var(--ease-out-3);
}
.speech-leave-active {
  transition: opacity 0.12s ease;
  pointer-events: none;
}
.speech-enter-from {
  opacity: 0;
  scale: 0.92;
}
.speech-leave-to {
  opacity: 0;
}
</style>
