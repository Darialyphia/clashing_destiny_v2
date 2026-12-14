import type { GameClient } from '@game/engine/src/client/client';
import { CardViewModel } from '@game/engine/src/client/view-models/card.model';
import type { PlayerViewModel } from '@game/engine/src/client/view-models/player.model';
import {
  CARD_LOCATIONS,
  type CardLocation
} from '@game/engine/src/card/card.enums';
import {
  COMBAT_STEPS,
  GAME_PHASES,
  INTERACTION_STATES
} from '@game/engine/src/game/game.enums';
import type { Ref } from 'vue';
import { useUserSettings } from '@/shared/composables/useUserSettings';

const AUTO_PASS_DELAY_MS = 1000;

const BOARD_LOCATIONS: Array<CardLocation | null> = [
  CARD_LOCATIONS.BASE,
  CARD_LOCATIONS.LEFT_BATTLEFIELD,
  CARD_LOCATIONS.RIGHT_BATTLEFIELD
];

const hasBoardAction = (card: CardViewModel) =>
  card.canMove ||
  card.canAttack ||
  card.canScore ||
  card.abilities.some(ability => ability.canUse);

// whether the player has nothing left to do but pass
const canAutoPass = (client: GameClient, playerId: string) => {
  if (client.isSpectator) return false;
  const state = client.state;

  // the same rules as the pass button
  if (state.phase.state !== GAME_PHASES.MAIN) return false;
  if (state.interaction.state !== INTERACTION_STATES.IDLE) return false;
  if (!client.getActivePlayerIds().includes(playerId)) return false;

  if (state.turn.initiativePlayer !== playerId) return false;
  // a combat in progress may still ask for a decision, such as blocking or retaliating
  if (state.combat.step !== COMBAT_STEPS.DECLARE_ATTACKER) return false;

  const player = state.entities[playerId] as PlayerViewModel;
  if (player.hand.some(card => card.canPlay)) return false;

  return !Object.values(state.entities).some(
    entity =>
      entity instanceof CardViewModel &&
      entity.player?.id === playerId &&
      BOARD_LOCATIONS.includes(entity.location) &&
      hasBoardAction(entity)
  );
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
      // client.value.pass();
    }, AUTO_PASS_DELAY_MS);
    onCleanup(() => clearTimeout(timeout));
  });
};
