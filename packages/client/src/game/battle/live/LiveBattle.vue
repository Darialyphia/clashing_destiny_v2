<script setup lang="ts">
import type { BattleLogEntry } from '../../composables/useBattleLog';
import type { PlayerClockState } from '../../composables/useGameSocket';
import type { BattleSide } from '../battle';
import BattleTable from '../BattleTable.vue';
import type { BoardSkin } from '../looks';
import { provideAbilities } from '../useAbilities';
import { provideBattleLog } from '../useBattleLog';
import { provideBattleParts } from '../useBattleParts';
import { provideCardPlay } from '../useCardPlay';
import { provideHiddenParts, type ScreenPart } from '../useHiddenParts';
import { provideTargeting } from '../useTargeting';
import { provideTurns } from '../useTurns';
import { provideUnitOrders } from '../useUnitOrders';
import { makeLiveCardPlay } from './live-card-play';
import { useLiveChoices } from './live-choices';
import { useLiveEffects } from './live-effects';
import { makeLiveGame } from './live-game';
import { useLiveLog } from './live-log';
import { makeLiveAbilities, makeLiveOrders } from './live-orders';
import { makeLiveTargets, makeSelection } from './live-targets';
import { useLiveShortcuts } from './live-shortcuts';
import { makeLiveTurns } from './live-turns';

/** The table, with the real game on it: the client of the game has to be provided. */
const {
  clocks,
  avatars = {},
  isTheirHandShown = false,
  isSingle = false,
  refusals = 0,
  skins,
  log
} = defineProps<{
  clocks?: Record<string, PlayerClockState>;
  /** by player id */
  avatars?: Record<string, string>;
  isTheirHandShown?: boolean;
  /** on the left battlefield only */
  isSingle?: boolean;
  /** how many times the player was stopped from doing something that the rules allow */
  refusals?: number;
  skins: Record<BattleSide, BoardSkin>;
  /** all that has happened: it's kept when the game is seen from the other side */
  log: readonly BattleLogEntry[];
}>();
const emit = defineEmits<{ menu: [] }>();
defineSlots<{
  /** instead of the button that ends the player's action */
  turn?: () => any;
  over?: () => any;
}>();

const game = makeLiveGame({
  avatars: () => avatars,
  isTheirHandShown: () => isTheirHandShown,
  isSingle: () => isSingle
});
const { battle } = game;
const parts = provideBattleParts(battle);
const { choices, details } = parts;
const turns = makeLiveTurns(game, choices, () => clocks);
provideTurns(turns);
provideBattleLog(useLiveLog(game, () => log));

const selection = makeSelection(game);
const play = makeLiveCardPlay(game, parts, selection, turns.whyNot);
provideCardPlay(play);
provideTargeting(makeLiveTargets(game, selection, play.isHeld), details);
provideUnitOrders(makeLiveOrders(game, turns.whyNot));
provideAbilities(makeLiveAbilities(game, turns.whyNot));
const { askAgain } = useLiveChoices(game, choices);
useLiveEffects(game, parts, turns, selection);
useLiveShortcuts(parts);
watch(
  () => refusals,
  () => {
    play.refuse();
    game.refuse();
    askAgain();
  }
);

const PARTS = {
  playerInfos: 'plates',
  reserveZone: 'funds',
  mana: 'costs',
  passButton: 'turnButton',
  victoryPoints: 'victoryPoints',
  initiativeIndicator: 'initiative',
  battleLog: 'log'
} as const satisfies Record<string, ScreenPart>;
provideHiddenParts(
  computed(() => {
    const { displayedElements } = game.client.value.ui;
    const keys = Object.keys(PARTS) as (keyof typeof PARTS)[];
    return new Set(
      keys.filter(key => !displayedElements[key]).map(key => PARTS[key])
    );
  })
);
</script>

<template>
  <BattleTable :battle="battle" :skins="skins" @menu="emit('menu')">
    <template v-if="$slots.turn" #turn><slot name="turn" /></template>
    <template #over><slot name="over" /></template>
  </BattleTable>
</template>
