import { useAuthedMutation } from '@/auth/composables/useAuth';
import { useToast } from '@/ui/composables/useToast';
import { getErrorMessage } from '@/utils/formatters';
import {
  api,
  CRAFTING_COST_PER_RARITY,
  DECRAFTING_REWARD_PER_RARITY,
  FOIL_CRAFTING_COST_MULTIPLIER,
  FOIL_DECRAFTING_REWARD_MULTIPLIER,
  type CardId
} from '@game/api';
import {
  FOIL_UPGRADE_COST_PER_RARITY,
  MIN_COPIES_OWNED_TO_ALLOW_FOIL_UPGRADE
} from '@game/api/src/convex/card/card.constants';
import type { CardBlueprint } from '@game/engine/src/card/card-blueprint';

export const useCrafting = (
  card: Ref<{
    card: CardBlueprint;
    id: string;
    isFoil: boolean;
    copiesOwned: number;
  }>,
  {
    onCraftSuccess,
    onDecraftSuccess,
    isQuiet = false
  }: {
    onCraftSuccess?: (data: { cardId: CardId }) => void;
    onDecraftSuccess?: (data: {
      cardId: CardId;
      remainingCopies: number;
    }) => void;
    /** the screen shows what was made itself: only the errors are notified */
    isQuiet?: boolean;
  } = {}
) => {
  const { add: addToast } = useToast();

  const decraftingReward = computed(() => {
    const multiplier = card.value.isFoil
      ? FOIL_DECRAFTING_REWARD_MULTIPLIER
      : 1;
    return DECRAFTING_REWARD_PER_RARITY[card.value.card.rarity] * multiplier;
  });

  const craftingCost = computed(() => {
    const multiplier = card.value.isFoil ? FOIL_CRAFTING_COST_MULTIPLIER : 1;
    return CRAFTING_COST_PER_RARITY[card.value.card.rarity] * multiplier;
  });

  const upgradeCost = computed(() => {
    if (card.value.isFoil) return 0;
    return FOIL_UPGRADE_COST_PER_RARITY[card.value.card.rarity];
  });

  const { mutate: craft, isLoading: isCrafting } = useAuthedMutation(
    api.cards.craft,
    {
      onSuccess: data => {
        onCraftSuccess?.({ cardId: data.cardId });
        if (isQuiet) return;
        addToast({
          title: 'Card crafted',
          description: `${card.value.card.name} was added to your collection.`,
          variant: 'success'
        });
      },
      onError: error => {
        addToast({
          title: 'Error crafting card',
          description: getErrorMessage(error),
          variant: 'error'
        });
      }
    }
  );

  const { mutate: decraft, isLoading: isDecrafting } = useAuthedMutation(
    api.cards.decraft,
    {
      onSuccess: data => {
        onDecraftSuccess?.({
          cardId: data.cardId,
          remainingCopies: data.remainingCopies
        });
        if (isQuiet) return;
        addToast({
          title:
            data.copiesDecrafted > 1
              ? 'Cards disenchanted'
              : 'Card disenchanted',
          description:
            data.copiesDecrafted > 1
              ? `${data.copiesDecrafted} copies of ${card.value.card.name} were disenchanted for ${data.craftingShardsGained} shards.`
              : `${card.value.card.name} was disenchanted for ${data.craftingShardsGained} shards.`,
          variant: 'success'
        });
      },
      onError: error => {
        addToast({
          title: 'Error disenchanting card',
          description: getErrorMessage(error),
          variant: 'error'
        });
      }
    }
  );

  const canUpgrade = computed(
    () =>
      !card.value.isFoil &&
      card.value.copiesOwned >= MIN_COPIES_OWNED_TO_ALLOW_FOIL_UPGRADE
  );
  const { mutate: upgrade, isLoading: isUpgrading } = useAuthedMutation(
    api.cards.upgradeCardToFoil,
    {
      onSuccess: () => {
        if (isQuiet) return;
        addToast({
          title: 'Card upgraded to foil',
          description: `${card.value.card.name} was upgraded to foil for ${upgradeCost.value} shards.`,
          variant: 'success'
        });
      },
      onError: error => {
        addToast({
          title: 'Error upgrading card to foil',
          description: getErrorMessage(error),
          variant: 'error'
        });
      }
    }
  );

  return {
    craftingCost,
    decraftingReward,
    upgradeCost,
    craft,
    isCrafting,
    decraft,
    isDecrafting,
    upgrade,
    isUpgrading,
    canUpgrade
  };
};
