import type { GameClient } from '@game/engine/src/client/client';
import type { Ref } from 'vue';
import { useUserSettings } from '@/shared/composables/useUserSettings';
import { sendNotification } from '@/utils/notifications';

/**
 * With the initiative notification setting on, notifies the player when they get the initiative
 * while the game's tab is in the background.
 * Takes the game client context because it is called in the component that provides it.
 */
export const useInitiativeNotification = ({
  client,
  playerId
}: {
  client: Ref<GameClient>;
  playerId: Ref<string>;
}) => {
  const { settings } = useUserSettings();

  const hasInitiative = computed(
    () =>
      client.value.isReady &&
      client.value.state.turn.initiativePlayer === playerId.value
  );

  watch(hasInitiative, (hasIt, hadIt) => {
    if (!hasIt || hadIt) return;
    if (!settings.value.gameplay.initiativeNotification) return;
    if (document.visibilityState !== 'hidden') return;

    void sendNotification('Your turn', {
      body: 'You have the initiative.',
      // replaces the previous one instead of piling up
      tag: 'initiative'
    });
  });
};
