import { useAuthedMutation, useAuthedQuery } from '@/auth/composables/useAuth';
import { api, type OpenBoosterPackOutput } from '@game/api';
import { useToast } from '@/ui/composables/useToast';
import type { CardBlueprint } from '@game/engine/src/card/card-blueprint';

export interface BoosterPackCardEntry {
  blueprint: CardBlueprint;
  isFoil: boolean;
}

export const useOpenBoosterPack = (
  onSuccess?: (data: OpenBoosterPackOutput) => void
) => {
  return useAuthedMutation(api.cards.openPack, {
    onSuccess
  });
};

/** Toasts its own errors, unless `showErrorToast` is false for a caller that reports them itself. */
export const useRerollBoosterPackCard = ({ showErrorToast = true } = {}) => {
  const { add: addToast } = useToast();

  return useAuthedMutation(api.cards.rerollPackCard, {
    onError: error => {
      if (!showErrorToast) return;
      addToast({
        title: 'Could not reroll this card',
        description: error.message,
        variant: 'error'
      });
    }
  });
};

export const useUnopenedBoosterPacks = () => {
  return useAuthedQuery(api.cards.unopenedPacks, {});
};

export const usePurchaseBoosterPacks = (onSuccess?: () => void) => {
  return useAuthedMutation(api.cards.purchasePacks, {
    onSuccess
  });
};
