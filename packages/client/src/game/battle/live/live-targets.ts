import {
  GAME_PHASES,
  INTERACTION_STATES
} from '@game/engine/src/game/game.enums';
import {
  WAITING,
  type TargetRequest,
  type TargetSource
} from '../useTargeting';
import type { LiveGame } from './live-game';

/** What the player can pick on the board for the card or the ability that asks for it, whoever shows it. */
export const makeSelection = (game: LiveGame) => {
  const { client, state, playerId } = game;

  const current = computed(() => {
    const { interaction } = state.value;
    if (client.value.isSpectator) return null;
    if (
      interaction.state !== INTERACTION_STATES.SELECTING_CARDS_ON_BOARD &&
      interaction.state !== INTERACTION_STATES.SELECTING_SPACE_ON_BOARD
    ) {
      return null;
    }
    return interaction.ctx.players.includes(playerId.value)
      ? interaction
      : null;
  });
  const sourceId = computed(() => current.value?.ctx.source ?? null);

  /** for a Location, that's all of its battlefield */
  const placeOf = (cardId: string) =>
    game.fieldOfLocation(cardId) ?? game.placeOf(cardId);
  /** what can be picked, by the id of its place on the board */
  const options = computed(() => {
    const interaction = current.value;
    const places = new Map<string, string>();
    if (interaction?.state === INTERACTION_STATES.SELECTING_SPACE_ON_BOARD) {
      for (const { id } of interaction.ctx.elligibleSpaces) places.set(id, id);
    } else if (interaction) {
      for (const id of interaction.ctx.elligibleCards) {
        const place = placeOf(id);
        if (place) places.set(place, id);
      }
    }
    return places;
  });
  const picked = computed(() => {
    const interaction = current.value;
    if (!interaction) return [];
    if (interaction.state === INTERACTION_STATES.SELECTING_SPACE_ON_BOARD) {
      return interaction.ctx.selectedSpaces.map(({ id }) => id);
    }
    return interaction.ctx.selectedCards.map(id => placeOf(id) ?? id);
  });
  const targets = computed(() => {
    const places = new Set(options.value.keys());
    picked.value.forEach(id => places.delete(id));
    return places;
  });

  /** the places that were picked for the last card: what it does starts from there */
  let lastPicked: string[] = [];
  watch(
    sourceId,
    id => {
      if (id) lastPicked = [];
    },
    { flush: 'sync' }
  );

  return {
    current,
    sourceId,
    picked,
    targets,
    lastPicked: () => lastPicked,
    areaOf: (id: string) => {
      const interaction = current.value;
      if (interaction?.state !== INTERACTION_STATES.SELECTING_SPACE_ON_BOARD) {
        return [];
      }
      return interaction.ctx.AOEForNextSpace?.[id] ?? [];
    },
    pick: (id: string) => {
      const target = options.value.get(id);
      if (!target || !current.value) return;
      lastPicked.push(id);
      const isSpace =
        current.value.state === INTERACTION_STATES.SELECTING_SPACE_ON_BOARD;
      client.value.dispatch(
        isSpace
          ? {
              type: 'selectSpaceOnBoard',
              payload: { playerId: playerId.value, id: target }
            }
          : {
              type: 'selectCardOnBoard',
              payload: { playerId: playerId.value, cardId: target }
            }
      );
    },
    commit: () => {
      if (
        current.value?.state === INTERACTION_STATES.SELECTING_SPACE_ON_BOARD
      ) {
        client.value.commitSpaceSelection();
      } else if (current.value) {
        client.value.commitCardSelection();
      }
    }
  };
};
export type LiveSelection = ReturnType<typeof makeSelection>;

/** Everything that is picked on the board, except for the first target of a card: it's dropped there. */
export const makeLiveTargets = (
  game: LiveGame,
  selection: LiveSelection,
  /** the card that asks is still being dragged, or was just dropped */
  isHeld: (cardId: string) => boolean
): TargetSource => {
  const { client, state } = game;
  const { current, sourceId, picked, targets } = selection;

  /** what the card that asks has yet to pay */
  const costOf = (cardId: string) => {
    const { phase } = state.value;
    const isPlayed =
      phase.state === GAME_PHASES.PLAY_CARD &&
      phase.ctx.card === cardId &&
      !game.placeOf(cardId);
    return isPlayed ? (game.find.value.card(cardId)?.upfrontCost ?? 0) : 0;
  };
  const request = computed<TargetRequest | null>(before => {
    const id = sourceId.value;
    if (!current.value || !id || isHeld(id)) return null;
    const { canCancel, canCommit, label } = current.value.ctx;
    const hasPicked = picked.value.length > 0;
    const next: TargetRequest = {
      label,
      count: null,
      sourceId: game.placeOf(id) ?? WAITING,
      canConfirm: canCommit && (hasPicked || canCancel),
      decline: canCancel ? 'Cancel' : canCommit && !hasPicked ? 'Skip' : null,
      cost: costOf(id)
    };
    // the state changes more often than what is asked
    return before && JSON.stringify(before) === JSON.stringify(next)
      ? before
      : next;
  });

  return {
    request,
    picked,
    targets,
    areaOf: selection.areaOf,
    pick: selection.pick,
    confirm: selection.commit,
    decline: () => {
      if (current.value?.ctx.canCancel) client.value.cancelInteraction();
      else selection.commit();
    }
  };
};
