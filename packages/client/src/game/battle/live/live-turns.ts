import {
  GAME_PHASES,
  INTERACTION_STATES
} from '@game/engine/src/game/game.enums';
import type { PlayerClockState } from '../../composables/useGameSocket';
import type { Choices } from '../useChoices';
import type { Banner, Scoring, Turns } from '../useTurns';
import type { LiveGame } from './live-game';

/** Whose move it is. What is shown between two turns is up to the effects. */
export const makeLiveTurns = (
  game: LiveGame,
  choices: Choices,
  /** by player id: none when they can take their time */
  clocks: () => Record<string, PlayerClockState> | undefined
) => {
  const { client, state, battle } = game;
  const isBetweenTurns = ref(false);
  const scoring = shallowRef<Scoring | null>(null);
  const banner = shallowRef<Banner | null>(null);

  const isIdle = () => {
    const { phase, interaction } = state.value;
    return (
      phase.state === GAME_PHASES.MAIN &&
      interaction.state === INTERACTION_STATES.IDLE
    );
  };
  const whyNot = () => {
    if (client.value.isSpectator) return 'You are only watching';
    if (state.value.phase.state === GAME_PHASES.GAME_END) {
      return 'The game is over';
    }
    if (choices.current.value) return choices.whyNot();
    if (isBetweenTurns.value) return 'The turn is over';
    if (!battle.value.hasInitiative) return "It's your opponent's turn";
    return game.isBusy() || !isIdle() || !game.isActive() ? 'One moment' : null;
  };

  const nameOf = (id: string) => battle.value.players[game.sideOf(id)].name;
  const watched = computed(() => {
    if (!client.value.isSpectator) return null;
    const { interaction } = state.value;
    const { players } = interaction.ctx;
    const isChoosing = interaction.state === INTERACTION_STATES.CHOOSING_CARDS;
    if (players.length > 1) {
      return {
        name: 'Both',
        detail: isChoosing ? 'are choosing' : 'are playing'
      };
    }
    const { mine, theirs } = battle.value.players;
    const initiative = battle.value.hasInitiative ? mine : theirs;
    return {
      name: isChoosing && players[0] ? nameOf(players[0]) : initiative.name,
      detail: isChoosing ? 'is choosing' : 'is playing'
    };
  });

  return {
    watched,
    isBetweenTurns,
    isLastTurn: computed(() => battle.value.turn >= battle.value.maxTurns),
    scoring,
    banner,
    clock: computed(() => {
      const active = Object.entries(clocks() ?? {}).filter(
        ([, clock]) => clock.isActive
      );
      // both run while both players choose something
      const running =
        active.find(([id]) => game.sideOf(id) === 'mine') ?? active[0];
      if (!running) return null;
      const [id, { max, remaining }] = running;
      return { side: game.sideOf(id), max, remaining };
    }),
    whyNot,
    pass: () => {
      if (whyNot()) return;
      game.markSending();
      client.value.pass();
    }
  } satisfies Turns;
};
export type LiveTurns = ReturnType<typeof makeLiveTurns>;
