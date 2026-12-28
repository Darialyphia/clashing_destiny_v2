import { computed, ref, watch, type MaybeRefOrGetter } from 'vue';
import { useIntervalFn } from '@vueuse/core';
import { isDefined } from '@game/shared';
import { CARD_KINDS, type CardKind } from '@game/engine/src/card/card.enums';
import { TypedEventEmitter } from '@game/engine/src/utils/typed-emitter';
import { ANIMATIONS_NAMES } from '@game/engine/src/game/game.enums';
import { assets } from '@/assets';

export interface SpriteData {
  id: string;
  frameSize: { w: number; h: number };
  sheetSize: { w: number; h: number };
  frames: { x: number; y: number; w: number; h: number }[];
  animations: Record<
    string,
    { startFrame: number; endFrame: number; frameDuration: number }
  >;
}

const FALLBACK_ANIMATION_BY_KIND: Record<CardKind, string> = {
  [CARD_KINDS.MINION]: ANIMATIONS_NAMES.BREATHING,
  [CARD_KINDS.SPELL]: ANIMATIONS_NAMES.DEFAULT,
  [CARD_KINDS.ARTIFACT]: ANIMATIONS_NAMES.DEFAULT,
  [CARD_KINDS.LOCATION]: ANIMATIONS_NAMES.DEFAULT,
  [CARD_KINDS.SECRET]: ANIMATIONS_NAMES.DEFAULT
};
export function useSprite({
  sprite,
  animationSequence,
  kind,
  scale = 1,
  repeat = () => true,
  scalePositionByPixelScale = false,
  animated = () => true
}: {
  sprite: MaybeRefOrGetter<SpriteData | null>;
  animationSequence: MaybeRefOrGetter<string[] | undefined>;
  kind: MaybeRefOrGetter<CardKind>;
  scale?: number;
  repeat?: MaybeRefOrGetter<boolean>;
  scalePositionByPixelScale?: boolean;
  animated?: MaybeRefOrGetter<boolean>;
}) {
  const emitter = new TypedEventEmitter<{
    sequenceEnd: { animationSequence: string[] };
    frame: { index: number; total: number };
  }>();
  const spriteRef = computed(() => toValue(sprite));
  const sequenceRef = computed(() => toValue(animationSequence));
  const kindRef = computed(() => toValue(kind));
  const repeatRef = computed(() => toValue(repeat));
  const animatedRef = computed(() => toValue(animated));

  const shouldAnimate = computed(
    () =>
      isDefined(sequenceRef.value) &&
      sequenceRef.value.length > 0 &&
      animatedRef.value
  );
  const isDone = ref(false);

  const sequenceToUse = computed(() => {
    if (sequenceRef.value && sequenceRef.value.length > 0) {
      return sequenceRef.value;
    }
    return [FALLBACK_ANIMATION_BY_KIND[kindRef.value]];
  });

  const currentSequenceIndex = ref(0);
  watch(sequenceToUse, () => {
    currentSequenceIndex.value = 0;
    isDone.value = false;
  });
  watch(repeatRef, () => {
    if (repeatRef.value) {
      isDone.value = false;
    }
  });

  const currentAnimation = computed(() => {
    if (!spriteRef.value) return null;
    const name = sequenceToUse.value[currentSequenceIndex.value];
    return spriteRef.value.animations[name];
  });

  const currentFrame = ref(0);

  watch(
    currentAnimation,
    anim => {
      if (anim) {
        currentFrame.value = anim.startFrame;
      } else {
        currentFrame.value = 0;
      }
    },
    { immediate: true }
  );
  useIntervalFn(
    () => {
      if (!shouldAnimate.value || isDone.value) return;
      // a sprite without this animation plays it in no time: whoever waits for it still hears it end
      if (!spriteRef.value || !currentAnimation.value) {
        if (currentSequenceIndex.value < sequenceToUse.value.length - 1) {
          currentSequenceIndex.value++;
          return;
        }
        if (!repeatRef.value) isDone.value = true;
        emitter.emit('sequenceEnd', {
          animationSequence: sequenceToUse.value
        });
        return;
      }
      const { startFrame, endFrame } = currentAnimation.value;

      const totalFrames = endFrame - startFrame + 1;

      if (currentFrame.value >= endFrame) {
        if (currentSequenceIndex.value < sequenceToUse.value.length - 1) {
          currentSequenceIndex.value++;
          // Manually update frame to avoid glitch before watcher runs
          const nextAnimName = sequenceToUse.value[currentSequenceIndex.value];
          const nextAnim = spriteRef.value.animations[nextAnimName];
          if (nextAnim) {
            currentFrame.value = nextAnim.startFrame;
          }
        } else {
          if (!repeatRef.value) {
            isDone.value = true;
          } else {
            currentFrame.value = startFrame;
          }

          emitter.emit('sequenceEnd', {
            animationSequence: sequenceToUse.value
          });
        }
      } else {
        currentFrame.value++;
      }
      emitter.emit('frame', {
        index: currentFrame.value - startFrame,
        total: totalFrames
      });
    },
    () => currentAnimation.value?.frameDuration ?? 100
  );

  const activeFrameRect = computed(() => {
    const frames = spriteRef.value?.frames;
    // the sprite can change for one with fewer frames
    const frame = frames?.[currentFrame.value] ?? frames?.[0];
    if (!frame) {
      return { x: 0, y: 0, width: 0, height: 0 };
    }
    return {
      x: frame.x,
      y: frame.y,
      width: frame.w * scale,
      height: frame.h * scale
    };
  });

  const bgPosition = computed(() => {
    const { x, y } = activeFrameRect.value;
    const pixelScale = scalePositionByPixelScale ? '* var(--pixel-scale)' : '';
    return `calc(-${scale} * ${x} ${pixelScale} * 1px) calc(-${scale} * ${y} ${pixelScale} * 1px)`;
  });

  const imageBg = computed(() => {
    return assets[`${spriteRef.value?.id}`]?.css ?? 'none';
  });

  onUnmounted(() => {
    emitter.removeAllListeners();
  });

  return {
    currentFrame,
    currentAnimation,
    activeFrameRect,
    bgPosition,
    imageBg,
    shouldAnimate,
    isDone,
    on: emitter.on.bind(emitter),
    off: emitter.off.bind(emitter),
    once: emitter.once.bind(emitter)
  };
}
