<script setup lang="ts">
import { api } from '@game/api';
import { useAuthedMutation } from '@/auth/composables/useAuth';
import { useToast } from '@/ui/composables/useToast';
import { getErrorMessage } from '@/utils/formatters';

/** For the alpha and beta tests: puts all the cards that the player is missing in a gift. */
const { add: addToast } = useToast();
const router = useRouter();

const { mutate: grantMissing, isLoading } = useAuthedMutation(
  api.cards.grantMyMissing,
  {
    onSuccess({ grantedCards }) {
      if (grantedCards.length) {
        router.push({ name: 'ClientV2Gifts' });
        return;
      }
      addToast({
        title: 'No missing cards',
        description: 'You have them all, or they are in your unopened gifts.'
      });
    },
    onError(error) {
      addToast({
        title: 'Could not get your missing cards',
        description: getErrorMessage(error),
        variant: 'error'
      });
    }
  }
);
</script>

<template>
  <button
    class="btn px-cut missing-cards"
    data-in="left"
    style="--i: 3"
    :disabled="isLoading"
    @click="grantMissing({})"
  >
    <span class="i-mdi-cards" />
    Get all missing cards
  </button>
</template>

<style scoped lang="postcss">
.missing-cards {
  position: absolute;
  left: 3rem;
  top: 57rem;
  width: 31rem;
  font-size: 1.3rem;
}
/* no room left under the tiles */
.is-compact .missing-cards {
  left: 35.5rem;
  top: 7.5rem;
  width: auto;
}
</style>
