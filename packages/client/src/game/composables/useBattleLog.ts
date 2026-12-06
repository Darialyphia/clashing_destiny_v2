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

export type BattleLogStatTone = 'damage' | 'heal' | 'exp' | 'vp';

export type BattleLogEventToken =
  | { kind: 'text'; text: string }
  | { kind: 'card'; card: CardViewModel }
  | { kind: 'player'; player: PlayerViewModel }
  | { kind: 'stat'; text: string; tone: BattleLogStatTone };

type ConsequenceCategory =
  | 'draw'
  | 'damage'
  | 'heal'
  | 'destroy'
  | 'discard'
  | 'retaliate'
  | 'effect'
  | 'exp'
  | 'level'
  | 'vp';

/**
 * Data kept on an entry so the next event can be merged into it
 */
type MergeKey =
  | { type: 'draw'; playerId: string; amount: number }
  | { type: 'damage'; sourceId: string; amount: number; targetIds: string[] };

export type BattleLogEntry = {
  id: number;
  /**
   * - input: an action declared by a player (attack, move, play a card...)
   * - marker: phase markers
   * - consequence: anything else, displayed as a result of the last input
   */
  kind: 'input' | 'marker' | 'consequence';
  tokens: BattleLogEventToken[];
  icon?: string;
  /**
   * The player who took the action (inputs), or whom the consequence is about
   */
  playerId?: string;
  category?: ConsequenceCategory;
  /**
   * for inputs: what the player did
   */
  inputType?: LoggedInputType;
  /**
   * for inputs: the card that acts (attacker, moved or played card...)
   */
  subjectCard?: CardViewModel;
  /**
   * kept to update the entry later: the card can be hidden when the input is declared
   */
  subjectCardId?: string;
  /**
   * 0 before the first turn starts
   */
  turn: number;
  merge?: MergeKey;
};

const INPUT_ICONS = {
  declareAttack: 'mdi:sword-cross',
  move: 'mdi:shoe-print',
  score: 'mdi:flag-checkered',
  pass: 'mdi:skip-next',
  declarePlayCard: 'mdi:cards-playing-outline',
  cancelPlayingCard: 'mdi:undo-variant',
  declareUseCardAbility: 'mdi:lightning-bolt',
  declareRetaliation: 'mdi:shield-sword',
  levelUp: 'mdi:arrow-up-bold-circle',
  surrender: 'mdi:flag-variant'
} as const satisfies Partial<Record<SerializedInput['type'], string>>;

const CONSEQUENCE_ICONS: Record<ConsequenceCategory, string> = {
  draw: 'mdi:cards-outline',
  damage: 'mdi:heart-broken',
  heal: 'mdi:heart-plus',
  destroy: 'mdi:skull',
  discard: 'mdi:delete-variant',
  retaliate: 'mdi:shield-sword',
  effect: 'mdi:auto-fix',
  exp: 'mdi:star-four-points',
  level: 'mdi:arrow-up-bold-circle',
  vp: 'mdi:trophy'
};

const PHASE_LABELS: Partial<Record<GamePhase, string>> = {
  [GAME_PHASES.DRAW]: 'Draw Phase',
  [GAME_PHASES.MAIN]: 'Main Phase',
  [GAME_PHASES.END]: 'End Phase',
  [GAME_PHASES.GAME_END]: 'Game Over'
};

export type LoggedInputType = keyof typeof INPUT_ICONS;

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

const stat = (value: string, tone: BattleLogStatTone): BattleLogEventToken => ({
  kind: 'stat',
  text: value,
  tone
});

const plural = (amount: number, word: string) =>
  `${amount} ${word}${amount > 1 ? 's' : ''}`;

/**
 * Joins tokens as "A", "A and B", "A, B and C"
 */
const enumerate = (tokens: BattleLogEventToken[]): BattleLogEventToken[] =>
  tokens.flatMap((token, index) => {
    if (index === 0) return [token];
    return [text(index === tokens.length - 1 ? 'and' : ','), token];
  });

type EntryDraft = Omit<BattleLogEntry, 'id' | 'turn'>;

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

  // A battlefield's Location sits on the side of the player who brought it
  const getLocationCard = (zone: string) => {
    const key =
      zone === CARD_LOCATIONS.LEFT_BATTLEFIELD
        ? 'leftBattlefield'
        : zone === CARD_LOCATIONS.RIGHT_BATTLEFIELD
          ? 'rightBattlefield'
          : null;
    if (!key) return undefined;
    for (const playerId of state.value.players) {
      const location = getPlayer(playerId)?.[key].locationCard as
        | CardViewModel
        | undefined;
      if (location) return location;
    }
    return undefined;
  };

  // The acting player is shown by the entry's color, not by a name
  const getInputEntry = (
    input: SerializedInput
  ): Pick<EntryDraft, 'tokens' | 'subjectCard' | 'subjectCardId'> | null => {
    switch (input.type) {
      case 'declareAttack':
        return {
          tokens: [
            cardToken(input.payload.attackerId, 'A card'),
            text('attacks'),
            cardToken(input.payload.targetId)
          ],
          subjectCard: getCard(input.payload.attackerId)
        };
      case 'move': {
        const location = getLocationCard(input.payload.zone);
        return {
          tokens: [
            cardToken(input.payload.cardId, 'A card'),
            text('moves to'),
            location
              ? { kind: 'card', card: location }
              : text(ZONE_NAMES[input.payload.zone] ?? input.payload.zone)
          ],
          subjectCard: getCard(input.payload.cardId)
        };
      }
      case 'score':
        return {
          tokens: [text('Scores with'), cardToken(input.payload.minionId)],
          subjectCard: getCard(input.payload.minionId)
        };
      case 'pass':
        return { tokens: [text('Passes')] };
      case 'declarePlayCard':
        return {
          tokens: [text('Plays'), cardToken(input.payload.id)],
          subjectCard: getCard(input.payload.id),
          subjectCardId: input.payload.id
        };
      case 'cancelPlayingCard':
        return { tokens: [text('Cancels playing a card')] };
      case 'declareUseCardAbility': {
        const card = getCard(input.payload.cardId);
        const ability = card?.abilities.find(
          ability => ability.abilityId === input.payload.abilityId
        );
        return {
          tokens: [
            text('Uses'),
            cardToken(input.payload.cardId),
            ...(ability ? [text(`(${ability.label})`)] : [])
          ],
          subjectCard: card
        };
      }
      case 'declareRetaliation':
        return { tokens: [text('Chooses to retaliate')] };
      case 'levelUp':
        return { tokens: [text('Levels up')] };
      case 'surrender':
        return { tokens: [text('Surrenders')] };
      default:
        return null;
    }
  };

  const drawTokens = (playerId: string, amount: number) => [
    playerToken(playerId),
    text(`draws ${plural(amount, 'card')}`)
  ];

  const damageTokens = (
    sourceId: string,
    amount: number,
    targetIds: string[]
  ) => [
    cardToken(sourceId, 'A card'),
    text('deals'),
    stat(`${amount} damage`, 'damage'),
    text('to'),
    ...enumerate(targetIds.map(id => cardToken(id)))
  ];

  const ownerOf = (cardId: string) => getCard(cardId)?.player.id;

  const getEventEntry = ({
    event,
    eventName
  }: SerializedStarEvent): EntryDraft | null => {
    const consequence = (
      category: ConsequenceCategory,
      tokens: BattleLogEventToken[],
      extra: Partial<EntryDraft> = {}
    ): EntryDraft => ({
      kind: 'consequence',
      category,
      icon: CONSEQUENCE_ICONS[category],
      tokens,
      ...extra
    });

    const discardEntry = (cardId: string) => {
      const card = getCard(cardId);
      return consequence(
        'discard',
        [
          card ? { kind: 'player', player: card.player } : text('A player'),
          text('discards'),
          cardToken(cardId)
        ],
        { playerId: card?.player.id }
      );
    };

    switch (eventName) {
      case GAME_EVENTS.AFTER_CHANGE_PHASE: {
        if (
          event.to.state === GAME_PHASES.PLAY_CARD ||
          event.from === GAME_PHASES.PLAY_CARD
        ) {
          return null;
        }
        const label = PHASE_LABELS[event.to.state];
        return label ? { kind: 'marker', tokens: [text(label)] } : null;
      }

      case GAME_EVENTS.PLAYER_AFTER_DRAW:
        return consequence('draw', drawTokens(event.player, event.amount), {
          playerId: event.player,
          merge: { type: 'draw', playerId: event.player, amount: event.amount }
        });

      case GAME_EVENTS.CARD_AFTER_TAKE_DAMAGE:
        return consequence(
          'damage',
          damageTokens(event.source, event.amount, [event.card.id]),
          {
            playerId: ownerOf(event.source),
            merge: {
              type: 'damage',
              sourceId: event.source,
              amount: event.amount,
              targetIds: [event.card.id]
            }
          }
        );

      case GAME_EVENTS.MINION_AFTER_HEAL:
        return consequence(
          'heal',
          [
            cardToken(event.card.id, 'A card'),
            text('is healed for'),
            stat(`${event.amount}`, 'heal')
          ],
          { playerId: ownerOf(event.card.id) }
        );

      case GAME_EVENTS.CARD_AFTER_DESTROY:
        return consequence(
          'destroy',
          [
            cardToken(event.card, 'A card'),
            text('is destroyed by'),
            cardToken(event.source)
          ],
          { playerId: ownerOf(event.card) }
        );

      case GAME_EVENTS.CARD_DISCARD:
        return discardEntry(event.card.id);

      case GAME_EVENTS.CARD_AFTER_CHANGE_LOCATION:
        if (
          event.from !== CARD_LOCATIONS.HAND ||
          event.to !== CARD_LOCATIONS.DISCARD_PILE
        ) {
          return null;
        }
        return discardEntry(event.card);

      case GAME_EVENTS.AFTER_DEFENDER_STRIKES:
        return consequence(
          'retaliate',
          [cardToken(event.defender, 'A card'), text('retaliates')],
          { playerId: ownerOf(event.defender) }
        );

      case GAME_EVENTS.CARD_EFFECT_TRIGGERED: {
        const card = getCard(event.card);
        if (!card) return consequence('effect', [text(event.message)]);
        // messages usually start with the card's name: don't repeat it
        const rest = event.message.startsWith(card.name)
          ? event.message.slice(card.name.length).trim()
          : `— ${event.message}`;
        return consequence(
          'effect',
          [{ kind: 'card', card }, ...(rest ? [text(rest)] : [])],
          { playerId: card.player.id }
        );
      }

      // case GAME_EVENTS.PLAYER_AFTER_GAIN_EXP:
      //   return consequence(
      //     'exp',
      //     [
      //       playerToken(event.player),
      //       text('gains'),
      //       stat(`${event.amount} EXP`, 'exp'),
      //       text(`(${event.total} total)`)
      //     ],
      //     { playerId: event.player }
      //   );

      // case GAME_EVENTS.PLAYER_AFTER_LEVEL_UP:
      //   return consequence(
      //     'level',
      //     [
      //       playerToken(event.player),
      //       text('reaches'),
      //       stat(`level ${event.newLevel}`, 'exp')
      //     ],
      //     { playerId: event.player }
      //   );

      case GAME_EVENTS.PLAYER_AFTER_GAIN_VICTORY_POINT:
        return consequence(
          'vp',
          [
            playerToken(event.player),
            text('gains'),
            stat('a victory point', 'vp'),
            text(`(${event.total}/${state.value.config.VICTORY_POINTS_TO_WIN})`)
          ],
          { playerId: event.player }
        );

      default:
        return null;
    }
  };

  /**
   * Merges a new entry into the previous one when they describe the same thing:
   * consecutive draws by a player, or the same damage dealt by a source to several targets
   */
  const tryMerge = (
    previous: BattleLogEntry | undefined,
    next: EntryDraft
  ): BattleLogEntry | null => {
    if (!previous?.merge || !next.merge) return null;
    const a = previous.merge;
    const b = next.merge;

    if (a.type === 'draw' && b.type === 'draw' && a.playerId === b.playerId) {
      const amount = a.amount + b.amount;
      return {
        ...previous,
        tokens: drawTokens(a.playerId, amount),
        merge: { ...a, amount }
      };
    }

    if (
      a.type === 'damage' &&
      b.type === 'damage' &&
      a.sourceId === b.sourceId &&
      a.amount === b.amount
    ) {
      const targetIds = [...a.targetIds, ...b.targetIds];
      return {
        ...previous,
        tokens: damageTokens(a.sourceId, a.amount, targetIds),
        merge: { ...a, targetIds }
      };
    }

    return null;
  };

  const entries = ref<BattleLogEntry[]>([]) as Ref<BattleLogEntry[]>;
  let nextId = 0;
  let currentTurn = 0;

  const addedListeners = new Set<(added: BattleLogEntry[]) => void>();
  const rebuildListeners = new Set<() => void>();

  // An opponent's card is hidden from the viewer when they declare playing it:
  // fill the entry in once the card is played
  const backfillPlayedCard = (cardId: string) => {
    const card = getCard(cardId);
    if (!card) return;
    for (let i = entries.value.length - 1; i >= 0; i--) {
      const entry = entries.value[i];
      if (
        entry.inputType === 'declarePlayCard' &&
        entry.subjectCardId === cardId
      ) {
        entries.value[i] = {
          ...entry,
          tokens: [text('Plays'), { kind: 'card', card }],
          subjectCard: card
        };
        return;
      }
    }
  };

  const pushEvents = (starEvents: SerializedStarEvent[]) => {
    const added: BattleLogEntry[] = [];

    starEvents.forEach(starEvent => {
      if (starEvent.eventName === GAME_EVENTS.TURN_START) {
        currentTurn = starEvent.event.turnCount + 1;
        // the phase changes before the turn starts: its marker belongs to the new turn
        for (let i = entries.value.length - 1; i >= 0; i--) {
          const entry = entries.value[i];
          if (entry.kind !== 'marker') break;
          entries.value[i] = { ...entry, turn: currentTurn };
        }
        return;
      }

      if (starEvent.eventName === GAME_EVENTS.CARD_AFTER_PLAY) {
        backfillPlayedCard(starEvent.event.card.id);
        return;
      }

      let draft: EntryDraft | null = null;
      if (starEvent.eventName === GAME_EVENTS.INPUT_START) {
        const input = starEvent.event;
        if (!isLoggedInput(input.type)) return;
        const inputEntry = getInputEntry(input);
        if (!inputEntry) return;
        draft = {
          kind: 'input',
          ...inputEntry,
          icon: INPUT_ICONS[input.type],
          inputType: input.type,
          playerId: input.payload.playerId
        };
      } else {
        draft = getEventEntry(starEvent);
      }
      if (!draft) return;

      const previous = entries.value.at(-1);
      const merged =
        previous?.turn === currentTurn ? tryMerge(previous, draft) : null;
      if (merged) {
        entries.value[entries.value.length - 1] = merged;
        return;
      }

      const entry: BattleLogEntry = {
        ...draft,
        id: nextId++,
        turn: currentTurn
      };
      entries.value.push(entry);
      added.push(entry);
    });

    if (added.length) addedListeners.forEach(listener => listener(added));
  };

  // the client only receives what happens after it got initialized:
  // rebuild everything that happened before from the events the server sent along
  const rebuild = (pastEvents: SerializedStarEvent[]) => {
    currentTurn = 0;
    entries.value = [];
    // history is not news: rebuild listeners run instead of added listeners
    const listeners = [...addedListeners];
    addedListeners.clear();
    pushEvents(pastEvents);
    listeners.forEach(listener => addedListeners.add(listener));
    rebuildListeners.forEach(listener => listener());
  };

  rebuild(client.value.isReady ? client.value.pastEvents : []);

  const unsubscribers: Array<() => void> = [];
  onMounted(() => {
    unsubscribers.push(
      client.value.onInitialized(({ pastEvents }) => rebuild(pastEvents)),
      client.value.onUpdateCompleted(snapshot => pushEvents(snapshot.events))
    );
  });
  onUnmounted(() => {
    unsubscribers.forEach(unsubscribe => unsubscribe());
  });

  return {
    entries,
    /**
     * Called with the entries that were appended, not with merged ones nor on rebuild
     */
    onEntriesAdded(listener: (added: BattleLogEntry[]) => void) {
      addedListeners.add(listener);
      return () => addedListeners.delete(listener);
    },
    onRebuild(listener: () => void) {
      rebuildListeners.add(listener);
      return () => rebuildListeners.delete(listener);
    }
  };
};
