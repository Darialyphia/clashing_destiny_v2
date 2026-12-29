import type { Ref } from 'vue';
import { KEYWORDS } from '@game/engine/src/card/card-keywords';
import type { CardViewModel } from '@game/engine/src/client/view-models/card.model';
import type { ModifierViewModel } from '@game/engine/src/client/view-models/modifier.model';
import { isDefined } from '@game/shared';
import { gameStateRef } from '../../composables/gameStateRef';

/**
 * The keywords that have a visual effect on the board: the ones that change what you would attack, target or move.
 * The others can be read by hovering the card.
 */
export const boardKeywordsOf = (
  card: CardViewModel,
  allModifiers: ModifierViewModel[]
) => {
  // unrevealed cards must not tell anything about themselves
  const modifiers = card.isRevealed
    ? allModifiers.filter(
        modifier =>
          isDefined(modifier) && modifier.isEnabled && modifier.stacks > 0
      )
    : [];
  const has = (keyword: { id: string }) =>
    modifiers.some(modifier => modifier.modifierType === keyword.id);
  const stacksOf = (keyword: { id: string }) =>
    modifiers
      .filter(modifier => modifier.modifierType === keyword.id)
      .reduce((total, modifier) => total + modifier.stacks, 0);

  return {
    protector: has(KEYWORDS.PROTECTOR),
    shield: has(KEYWORDS.SHIELD),
    // an exhausted minion loses the protection of Stealth
    stealth: has(KEYWORDS.STEALTH) && !card.isExhausted,
    intimidate: has(KEYWORDS.INTIMIDATE),
    vigilant: has(KEYWORDS.VIGILANT),
    ephemeral: has(KEYWORDS.EPHEMERAL),
    rooted: has(KEYWORDS.ROOTED),
    stunned: stacksOf(KEYWORDS.STUNNED),
    // read from the card's keywords: when it comes from an aura, the modifier has a type of its own
    vulnerable:
      card.isRevealed && card.keywords.includes(KEYWORDS.VULNERABLE.id),
    empowered: has(KEYWORDS.EMPOWERED),
    // from the card's keywords too, which only have it while there is enough influence
    zeal: card.isRevealed && card.keywords.includes(KEYWORDS.ZEAL.id),
    onDestroyed: has(KEYWORDS.ON_DESTROYED),
    burn: stacksOf(KEYWORDS.BURN)
  };
};
export type BoardCardKeywords = ReturnType<typeof boardKeywordsOf>;

export const useBoardCardKeywords = (card: Ref<CardViewModel>) =>
  gameStateRef(() => boardKeywordsOf(card.value, card.value.modifiers));
