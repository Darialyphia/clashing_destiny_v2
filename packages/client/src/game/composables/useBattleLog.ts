import type { CardViewModel } from '@game/engine/src/client/view-models/card.model';
import type { PlayerViewModel } from '@game/engine/src/client/view-models/player.model';
import { GAME_PHASES, type GamePhase } from '@game/engine/src/game/game.enums';
import {
  GAME_EVENTS,
  type SerializedStarEvent
} from '@game/engine/src/game/game.events';
import { useGameState, useGameClient } from './useGameClient';
import { CARD_LOCATIONS } from '@game/engine/src/card/card.enums';
import type { SerializedInput } from '@game/engine/src/input/input-system';

type BattleLogEventToken =
  | {
      kind: 'text';
      text: string;
    }
  | { kind: 'card'; card: CardViewModel }
  | {
      kind: 'player';
      player: PlayerViewModel;
    }
  | { kind: 'game-turn-start'; turn: number }
  | { kind: 'game-phase-change'; phase: GamePhase }
  | { kind: 'initiative-change'; player: PlayerViewModel };

export type BattleLogEntry = {
  tokens: BattleLogEventToken[];
  /**
   * - input: an action declared by a player (attack, move, play a card...)
   * - marker: turn / phase / initiative markers
   * - consequence: anything else, displayed as a result of the last input
   */
  kind: 'input' | 'marker' | 'consequence';
  icon?: string;
};

export type BattleLogEvents = BattleLogEntry[];

const MARKER_TOKENS = new Set<BattleLogEventToken['kind']>([
  'game-turn-start',
  'game-phase-change',
  'initiative-change'
]);

const INPUT_ICONS = {
  declareAttack: 'mdi:sword-cross',
  move: 'mdi:shoe-print',
  score: 'mdi:flag-checkered',
  pass: 'mdi:skip-next',
  declarePlayCard: 'mdi:cards-playing-outline'
} as const satisfies Record<string, string>;

type LoggedInputType = keyof typeof INPUT_ICONS;

const isLoggedInput = (type: string): type is LoggedInputType =>
  type in INPUT_ICONS;

const ZONE_NAMES: Record<string, string> = {
  [CARD_LOCATIONS.BASE]: 'the base',
  [CARD_LOCATIONS.LEFT_BATTLEFIELD]: 'the left battlefield',
  [CARD_LOCATIONS.RIGHT_BATTLEFIELD]: 'the right battlefield'
};

const text = (value: string): BattleLogEventToken => ({
  kind: 'text',
  text: value
});

const plural = (amount: number, word: string) =>
  `${amount} ${word}${amount > 1 ? 's' : ''}`;

export const useBattleLog = () => {
  const state = useGameState();
  const { client } = useGameClient();

  const getPlayer = (id: string) =>
    state.value.entities[id] as PlayerViewModel | undefined;
  const getCard = (id: string) =>
    state.value.entities[id] as CardViewModel | undefined;

  // Entities can be missing, for example a card hidden from the viewer:
  // fall back to plain text instead of crashing the template
  const cardToken = (id: string, fallback = 'a card'): BattleLogEventToken => {
    const card = getCard(id);
    return card ? { kind: 'card', card } : text(fallback);
  };
  const playerToken = (
    id: string,
    fallback = 'A player'
  ): BattleLogEventToken => {
    const player = getPlayer(id);
    return player ? { kind: 'player', player } : text(fallback);
  };

  const getInputTokens = (
    input: SerializedInput
  ): BattleLogEventToken[] | null => {
    const player = playerToken(input.payload.playerId);

    switch (input.type) {
      case 'declareAttack':
        return [
          player,
          text('attacks'),
          cardToken(input.payload.targetId),
          text('with'),
          cardToken(input.payload.attackerId)
        ];
      case 'move':
        return [
          player,
          text('moves'),
          cardToken(input.payload.cardId),
          text(`to ${ZONE_NAMES[input.payload.zone] ?? input.payload.zone}`)
        ];
      case 'score':
        return [player, text('scores with'), cardToken(input.payload.minionId)];
      case 'pass':
        return [player, text('passes')];
      case 'declarePlayCard':
        return [player, text('plays'), cardToken(input.payload.id)];
      default:
        return null;
    }
  };

  const getEventTokens = ({
    event,
    eventName
  }: SerializedStarEvent): BattleLogEventToken[] => {
    switch (eventName) {
      case GAME_EVENTS.TURN_START:
        return [{ kind: 'game-turn-start', turn: event.turnCount + 1 }];

      case GAME_EVENTS.TURN_INITATIVE_CHANGE: {
        const player = getPlayer(event.newInitiativePlayer);
        return player ? [{ kind: 'initiative-change', player }] : [];
      }

      case GAME_EVENTS.AFTER_CHANGE_PHASE:
        if (
          event.to.state === GAME_PHASES.PLAY_CARD ||
          event.from === GAME_PHASES.PLAY_CARD
        ) {
          return [];
        }
        return [{ kind: 'game-phase-change', phase: event.to.state }];

      case GAME_EVENTS.ABILITY_AFTER_USE:
        return [cardToken(event.card), text('uses an ability')];

      case GAME_EVENTS.PLAYER_AFTER_DRAW:
        return [
          playerToken(event.player),
          text(`draws ${plural(event.amount, 'card')}`)
        ];

      case GAME_EVENTS.CARD_AFTER_TAKE_DAMAGE:
        return [
          cardToken(event.card.id),
          text(`takes ${event.amount} damage from`),
          cardToken(event.source)
        ];

      case GAME_EVENTS.MINION_AFTER_HEAL:
        return [cardToken(event.card.id), text(`is healed for ${event.amount}`)];

      case GAME_EVENTS.CARD_AFTER_DESTROY:
        return [
          cardToken(event.card),
          text('is destroyed by'),
          cardToken(event.source)
        ];

      case GAME_EVENTS.CARD_DISCARD: {
        const card = getCard(event.card.id);
        return [
          card ? { kind: 'player', player: card.player } : text('A player'),
          text('discards'),
          cardToken(event.card.id)
        ];
      }

      case GAME_EVENTS.CARD_AFTER_CHANGE_LOCATION: {
        if (
          event.from !== CARD_LOCATIONS.HAND ||
          event.to !== CARD_LOCATIONS.DISCARD_PILE
        ) {
          return [];
        }
        const card = getCard(event.card);
        return [
          card ? { kind: 'player', player: card.player } : text('A player'),
          text('discards'),
          cardToken(event.card)
        ];
      }

      case GAME_EVENTS.AFTER_DEFENDER_STRIKES:
        return [cardToken(event.defender), text('retaliates')];

      case GAME_EVENTS.CARD_EFFECT_TRIGGERED:
        return [text(event.message)];

      case GAME_EVENTS.PLAYER_AFTER_GAIN_EXP:
        return [
          playerToken(event.player),
          text(`gains ${event.amount} EXP (${event.total} total)`)
        ];

      case GAME_EVENTS.PLAYER_AFTER_LEVEL_UP:
        return [
          playerToken(event.player),
          text(`reaches level ${event.newLevel}`)
        ];

      case GAME_EVENTS.PLAYER_AFTER_GAIN_VICTORY_POINT:
        return [
          playerToken(event.player),
          text(
            `gains a victory point (${event.total}/${state.value.config.VICTORY_POINTS_TO_WIN})`
          )
        ];

      default:
        return [];
    }
  };

  const events = ref<BattleLogEvents>([
    { kind: 'marker', tokens: [text('Game started')] }
  ]);

  onMounted(() => {
    client.value.onUpdateCompleted(snapshot => {
      snapshot.events.forEach(starEvent => {
        if (starEvent.eventName === GAME_EVENTS.INPUT_START) {
          const input = starEvent.event;
          if (!isLoggedInput(input.type)) return;
          const tokens = getInputTokens(input);
          if (!tokens) return;
          events.value.push({
            kind: 'input',
            tokens,
            icon: INPUT_ICONS[input.type]
          });
          return;
        }

        const tokens = getEventTokens(starEvent);
        if (tokens.length === 0) return;
        events.value.push({
          kind: tokens.some(token => MARKER_TOKENS.has(token.kind))
            ? 'marker'
            : 'consequence',
          tokens
        });
      });
    });
  });

  return events as Ref<BattleLogEvents>;
};
