import type { CardViewModel } from '@game/engine/src/client/view-models/card.model';
import { assets, sprites } from '@/assets';
import { useBattleLogCardVisibility } from './useBattleLogCardVisibility';

/**
 * CSS variables to display a still frame of a card's idle animation as a background:
 * --sprite-image, --sprite-width, --sprite-height, --sprite-position, --sprite-size.
 * Null when the card has no sprite, or is face down for the viewer.
 */
export const useCardStillSprite = (
  card: MaybeRefOrGetter<CardViewModel | undefined>,
  scale: number,
  offset?: (ctx: { frameSize: { x: number; y: number } }) => {
    x: number;
    y: number;
  }
) => {
  const { isHidden } = useBattleLogCardVisibility();

  return computed(() => {
    const value = toValue(card);
    // don't reveal what a face down card is
    if (!value || isHidden(value)) return null;
    const data = sprites[value.art.sprite];
    const image = assets[value.art.sprite]?.css;
    if (!data || !image) return null;

    const animation = data.animations.breathing ?? data.animations.default;
    const frame = animation?.startFrame ?? 0;
    const offsetValue = offset?.({
      frameSize: { x: data.frameSize.w, y: data.frameSize.h }
    }) ?? { x: 0, y: 0 };
    return {
      '--sprite-image': image,
      '--sprite-width': `${data.frameSize.w * scale}px`,
      '--sprite-height': `${data.frameSize.h * scale}px`,
      '--sprite-position': `${-frame * data.frameSize.w * scale + offsetValue.x}px ${offsetValue.y}px`,
      '--sprite-size': `${data.sheetSize.w * scale}px ${data.sheetSize.h * scale}px`
    };
  });
};
