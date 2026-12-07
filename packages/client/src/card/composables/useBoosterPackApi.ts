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

export const useRerollBoosterPackCard = () => {
  const { add: addToast } = useToast();

  return useAuthedMutation(api.cards.rerollPackCard, {
    onError: error => {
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
