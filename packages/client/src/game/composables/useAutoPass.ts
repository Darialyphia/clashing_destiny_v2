import type { GameClient } from '@game/engine/src/client/client';
import { CardViewModel } from '@game/engine/src/client/view-models/card.model';
import type { PlayerViewModel } from '@game/engine/src/client/view-models/player.model';
import {
  COMBAT_STEPS,
  GAME_PHASES,
  INTERACTION_STATES
} from '@game/engine/src/game/game.enums';
import type { Ref } from 'vue';
import { useUserSettings } from '@/shared/composables/useUserSettings';
import { isDefined } from '@game/shared';

const AUTO_PASS_DELAY_MS = 1000;

const hasBoardAction = (card: CardViewModel) =>
  card.canMove ||
  card.canAttack ||
  card.canScore ||
  card.abilities.some(ability => ability.canUse);

const canAutoPass = (client: GameClient, playerId: string) => {
  if (client.isSpectator) return false;
  const state = client.state;

  if (state.phase.state !== GAME_PHASES.MAIN) return false;
  if (state.interaction.state !== INTERACTION_STATES.IDLE) return false;
  if (!client.getActivePlayerIds().includes(playerId)) return false;
  if (state.turn.initiativePlayer !== playerId) return false;
  if (state.combat.step !== COMBAT_STEPS.DECLARE_ATTACKER) return false;

  const player = state.entities[playerId] as PlayerViewModel;
  const canPlayCardInHand = player.hand.some(card => {
    return card.canPlay;
  });
  if (canPlayCardInHand) return false;

  const cardsOnBoard = [
    ...player.base,
    ...player.leftBattlefield.spaces,
    ...player.rightBattlefield.spaces
  ]
    .map(space => space.card)
    .filter(isDefined);

  return cardsOnBoard.every(card => {
    const hasAction = hasBoardAction(card);
    return !hasAction;
  });
};

/**
 * With the auto pass setting on, passes for the player after a short delay
 * when they have the initiative but nothing they could do with it.
 * Takes the game client context because it is called in the component that provides it.
 */
export const useAutoPass = ({
  client,
  playerId
}: {
  client: Ref<GameClient>;
  playerId: Ref<string>;
}) => {
  const { settings } = useUserSettings();

  const isAutoPassPossible = () =>
    settings.value.gameplay.autoPass &&
    client.value.isReady &&
    canAutoPass(client.value, playerId.value);

  // changes with every game update while auto passing is possible, so a pass is sent once per state
  const autoPassKey = computed(() => {
    if (!isAutoPassPossible()) return null;
    return `${playerId.value}:${client.value.nextSnapshotId}`;
  });

  watch(autoPassKey, (key, _, onCleanup) => {
    if (key === null) return;
    const timeout = setTimeout(() => {
      // the state may have moved on during the delay
      if (autoPassKey.value !== key || !isAutoPassPossible()) return;
      client.value.pass();
    }, AUTO_PASS_DELAY_MS);
    onCleanup(() => clearTimeout(timeout));
  });
};
