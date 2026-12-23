import type { Ref } from 'vue';
import { KEYWORDS } from '@game/engine/src/card/card-keywords';
import type { CardViewModel } from '@game/engine/src/client/view-models/card.model';
import { isDefined } from '@game/shared';
import { gameStateRef } from '../../composables/gameStateRef';

/**
 * The keywords that have a visual effect on the board: the ones that change what you would attack, target or move.
 * The others can be read by hovering the card.
 */
export const useBoardCardKeywords = (card: Ref<CardViewModel>) =>
  gameStateRef(() => {
    // unrevealed cards must not tell anything about themselves
    const modifiers = card.value.isRevealed
      ? card.value.modifiers.filter(
          modifier =>
            isDefined(modifier) && modifier.isEnabled && modifier.stacks > 0
        )
      : [];
    const has = (keyword: { id: string }) =>
      modifiers.some(modifier => modifier.modifierType === keyword.id);
    const isExhausted = card.value.isExhausted;

    return {
      protector: has(KEYWORDS.PROTECTOR),
      shield: has(KEYWORDS.SHIELD),
      // an exhausted minion loses the protection of Stealth
      stealth: has(KEYWORDS.STEALTH) && !isExhausted,
      intimidate: has(KEYWORDS.INTIMIDATE),
      vigilant: has(KEYWORDS.VIGILANT),
      ephemeral: has(KEYWORDS.EPHEMERAL),
      rooted: has(KEYWORDS.ROOTED),
      stunned: has(KEYWORDS.STUNNED),
      // read from the card's keywords: when it comes from an aura, the modifier has a type of its own
      vulnerable:
        card.value.isRevealed &&
        card.value.keywords.includes(KEYWORDS.VULNERABLE.id),
      onDestroyed: has(KEYWORDS.ON_DESTROYED),
      burn: modifiers
        .filter(modifier => modifier.modifierType === KEYWORDS.BURN.id)
        .reduce((total, modifier) => total + modifier.stacks, 0)
    };
  });

export type BoardCardKeywords = ReturnType<
  typeof useBoardCardKeywords
>['value'];
