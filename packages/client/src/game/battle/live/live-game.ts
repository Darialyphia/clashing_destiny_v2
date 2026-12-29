import { CARD_KINDS } from '@game/engine/src/card/card.enums';
import { GAME_PHASES } from '@game/engine/src/game/game.enums';
import type { PlayerViewModel } from '@game/engine/src/client/view-models/player.model';
import { isDefined } from '@game/shared';
import { avatarNameOf } from '@/client-v2/avatars';
import {
  useGameClient,
  useGameState,
  useOpponentPlayer
} from '../../composables/useGameClient';
import {
  scoreId,
  spacesOf,
  type Battle,
  type BattleField,
  type BattlePlayer,
  type BattleSide,
  type BattleSpace,
  type CardFace,
  type HandCard
} from '../battle';
import { moodOf } from '../looks';
import { keepSame } from './keep-same';
import {
  effectsOfField,
  faceOfCard,
  handCardOf,
  makeFinder,
  modifiersOfCard,
  occupantOf,
  pileCardOf,
  type Finder
} from './live-face';

/** In milliseconds: online, an answer can take a while. */
const NO_ANSWER = 3000;
const FIELDS = ['left', 'right'] as const;
const keyOf = (id: BattleField['id']) =>
  id === 'left' ? 'leftBattlefield' : 'rightBattlefield';

/**
 * What has already been shown, but isn't in the state of the game yet:
 * what a move does is told event by event, and the state only follows once they have all played.
 */
const makeAhead = () => {
  const maps = {
    /** by card */
    hp: shallowReactive(new Map<string, number>()),
    /** the space where a card is now, by card */
    places: shallowReactive(new Map<string, string>()),
    /** the cards that have left the board */
    gone: shallowReactive(new Set<string>()),
    /** the Location of a battlefield, by field: nothing between two of them */
    locations: shallowReactive(new Map<BattleField['id'], string | null>()),
    /** by field and side, see `influenceId` */
    influence: shallowReactive(new Map<string, number>()),
    /** by player */
    points: shallowReactive(new Map<string, number>()),
    mana: shallowReactive(new Map<string, number>())
  };
  /** a secret that is about to be revealed */
  const triggered = ref<string | null>(null);
  /** the player who has the initiative */
  const initiative = ref<string | null>(null);
  const passed = ref<string | null>(null);
  return {
    ...maps,
    triggered,
    initiative,
    passed,
    clear: () => {
      Object.values(maps).forEach(map => map.clear());
      triggered.value = null;
      initiative.value = null;
      passed.value = null;
    }
  };
};
export const influenceId = (fieldId: BattleField['id'], side: BattleSide) =>
  `${fieldId}-${side}`;

/** The game that is played, as the board draws it, and what is needed to act on it. */
export const makeLiveGame = (options: {
  /** by player id */
  avatars: () => Record<string, string>;
  /** the player plays both sides, or is learning */
  isTheirHandShown: () => boolean;
  /** only the left battlefield is used, like in the first missions of the tutorial */
  isSingle: () => boolean;
}) => {
  const { client, playerId } = useGameClient();
  const state = useGameState();
  const opponent = useOpponentPlayer();
  const ahead = makeAhead();
  /** a card of the player that is being played: the game has already taken it out of the hand, but they still hold it */
  const kept = shallowRef<{ id: string; index: number } | null>(null);
  /** it was released, and the game hasn't answered yet: it's not in the hand any more, but it isn't anywhere else */
  const sent = ref<string | null>(null);
  /** a card of the player that was put on the board, before the game does: it can ask for targets first */
  const landing = shallowRef<{ id: string; spaceId: string } | null>(null);
  /** something was asked of the game */
  const isSending = ref(false);
  let sendingTimer = 0;

  // the state changes in place, and sometimes out of Vue's sight
  const version = ref(0);

  const finder = computed(() => {
    void version.value;
    return makeFinder(state.value);
  });
  const ids = computed(() => ({
    mine: playerId.value,
    theirs: state.value.players.find(id => id !== playerId.value)!
  }));
  const sideOf = (id: string): BattleSide =>
    id === playerId.value ? 'mine' : 'theirs';

  const playerOf = (side: BattleSide, find: Finder): BattlePlayer => {
    const player = find.player(ids.value[side])!;
    const cards = player.serialize().hand.map(slot => ({
      isRevealed: slot.isRevealed,
      card: find.card(slot.cardId)
    }));
    let hand: HandCard[] = [];
    if (side === 'mine') {
      const known = cards.map(({ card }) => card).filter(isDefined);
      const held = kept.value && find.card(kept.value.id);
      if (held && !known.some(({ id }) => id === held.id)) {
        known.splice(kept.value!.index, 0, held);
      }
      hand = known
        .filter(({ id }) => id !== sent.value && id !== landing.value?.id)
        .map(card => handCardOf(card, find));
    }
    const pileOf = (pile: 'discardPile' | 'banishPile') =>
      player
        .serialize()
        [pile].map(find.card)
        .filter(isDefined)
        .map(card => pileCardOf(card, find));
    return {
      id: player.id,
      side,
      name: player.name,
      avatar: options.avatars()[player.id] ?? avatarNameOf(player.name),
      victoryPoints: ahead.points.get(player.id) ?? player.victoryPoints,
      mana: ahead.mana.get(player.id) ?? player.mana,
      reserveSize: player.reserveSize,
      handSize: side === 'mine' ? hand.length : player.handSize,
      remainingCardsInMainDeck: player.remainingCardsInMainDeck,
      discardPile: pileOf('discardPile'),
      banishPile: pileOf('banishPile'),
      base: player.boardSide.base.map(id => spaceOf(id, find)),
      hand,
      shownHand:
        side === 'theirs'
          ? cards.map(({ card, isRevealed }) =>
              card && (isRevealed || options.isTheirHandShown())
                ? faceOfCard(card, find)
                : null
            )
          : undefined
    };
  };
  /** the card that is on a space now */
  const cardOn = (spaceId: string, find: Finder) => {
    if (landing.value?.spaceId === spaceId) return find.card(landing.value.id);
    for (const [cardId, place] of ahead.places) {
      if (place === spaceId && !ahead.gone.has(cardId))
        return find.card(cardId);
    }
    const card = find.card(find.space(spaceId)?.serialize().card);
    if (!card || ahead.gone.has(card.id) || ahead.places.has(card.id)) return;
    return card;
  };
  const spaceOf = (id: string, find: Finder): BattleSpace => {
    const card = cardOn(id, find);
    const occupant = card ? occupantOf(card, find) : null;
    const hp = card && ahead.hp.get(card.id);
    if (occupant?.kind === 'MINION') {
      // a blow can take more than there is
      occupant.hp = Math.max(0, hp ?? occupant.hp);
    }
    return { id, occupant };
  };

  /** it's gone for a moment, when the next one takes its place */
  const lastLocations: Partial<Record<BattleField['id'], CardFace>> = {};
  const fieldOf = (id: BattleField['id'], find: Finder): BattleField | null => {
    const sides = {
      mine: find.player(ids.value.mine)!.boardSide[keyOf(id)],
      theirs: find.player(ids.value.theirs)!.boardSide[keyOf(id)]
    };
    const settled = find.card(
      sides.mine.locationCard || sides.theirs.locationCard
    );
    const moved = ahead.locations.get(id);
    const card = moved === undefined ? settled : find.card(moved);
    const location = card ? faceOfCard(card, find) : lastLocations[id];
    if (!location) return null;
    lastLocations[id] = location;
    const secretOf = (side: BattleSide) => {
      const secret = find.card(sides[side].secretCard);
      if (!secret || ahead.gone.has(secret.id)) return null;
      const isKnown = side === 'mine' || secret.isRevealed;
      return {
        id: secret.id,
        face: isKnown ? faceOfCard(secret, find) : null,
        isTriggered: ahead.triggered.value === secret.id,
        owed: isKnown
          ? Math.max(0, (secret.manaCost ?? 0) - (secret.upfrontCost ?? 0))
          : undefined
      };
    };
    const influenceOf = (side: BattleSide, score: number) =>
      ahead.influence.get(influenceId(id, side)) ?? score;
    return {
      id,
      location,
      locationId: card?.id,
      locationModifiers: card ? modifiersOfCard(card, find) : [],
      mood: moodOf(location),
      // they stay at the battlefield when its Location moves away
      effects: settled ? effectsOfField(settled, find, sideOf) : [],
      spaces: {
        mine: sides.mine.spaces.map(space => spaceOf(space, find)),
        theirs: sides.theirs.spaces.map(space => spaceOf(space, find))
      },
      secret: { mine: secretOf('mine'), theirs: secretOf('theirs') },
      influence: {
        mine: influenceOf('mine', sides.mine.commandmentScore),
        theirs: influenceOf('theirs', sides.mine.opponentCommandmentScore)
      }
    };
  };

  const battle = computed<Battle>(before => {
    const find = finder.value;
    const { turn, config } = state.value;
    const [passedId] = turn.passedPlayers;
    const lastPassed = ahead.passed.value ?? passedId;
    return keepSame(before, {
      pointsToWin: config.VICTORY_POINTS_TO_WIN,
      turn: turn.elapsedTurns + 1,
      maxTurns: config.MAX_TURNS,
      hasInitiative:
        (ahead.initiative.value ?? turn.initiativePlayer) === playerId.value,
      passed: lastPassed ? sideOf(lastPassed) : null,
      players: {
        mine: playerOf('mine', find),
        theirs: playerOf('theirs', find)
      },
      fields: FIELDS.filter(id => id === 'left' || !options.isSingle())
        .map(id => fieldOf(id, find))
        .filter(isDefined)
    });
  });

  // --- the state has caught up with what was shown
  const isPlaying = (cardId: string) => {
    const { phase } = state.value;
    return phase.state === GAME_PHASES.PLAY_CARD && phase.ctx.card === cardId;
  };
  const settle = () => {
    window.clearTimeout(sendingTimer);
    isSending.value = false;
    ahead.clear();
    sent.value = null;
    if (landing.value && !isPlaying(landing.value.id)) landing.value = null;
    if (kept.value && !isPlaying(kept.value.id)) kept.value = null;
    version.value++;
  };
  const unsubscribe = [
    client.value.onUpdate(() => {
      version.value++;
    }),
    client.value.onUpdateCompleted(settle),
    client.value.onInitialized(settle)
  ];
  onUnmounted(() => {
    unsubscribe.forEach(stop => stop());
    window.clearTimeout(sendingTimer);
  });

  /** what was asked isn't going to happen */
  const refuse = () => {
    if (!client.value.isPlayingFx) settle();
  };

  /** where a card of the board is: its space, or the place where minions score for a Location */
  const placeOf = (cardId: string): string | null => {
    const at = spacesOf(battle.value).find(
      ({ space }) => space.occupant?.id === cardId
    );
    if (at) return at.space.id;
    const field = fieldOfLocation(cardId);
    return field && scoreId({ id: field });
  };
  const sidesOfField = (id: BattleField['id']) =>
    Object.values(ids.value)
      .map(player => finder.value.player(player)?.boardSide[keyOf(id)])
      .filter(isDefined);
  const fieldOfLocation = (cardId: string) =>
    battle.value.fields.find(({ locationId }) => locationId === cardId)?.id ??
    null;

  return {
    client,
    state,
    playerId,
    opponent: opponent as Readonly<Ref<PlayerViewModel>>,
    battle,
    ahead,
    kept,
    sent,
    landing,
    sideOf,
    find: finder,
    placeOf,
    fieldOfLocation,
    /** each player has their own half of a battlefield, with an id of its own */
    fieldOfBattlefield: (battlefieldId: string) =>
      FIELDS.find(id =>
        sidesOfField(id).some(field => field.id === battlefieldId)
      ) ?? null,
    /** where a secret is set */
    placeOfSecret: (cardId: string) => {
      for (const side of ['mine', 'theirs'] as const) {
        const id = FIELDS.find(
          field =>
            finder.value.player(ids.value[side])?.boardSide[keyOf(field)]
              .secretCard === cardId
        );
        if (id) return { id, side };
      }
      return null;
    },
    faceOf: (cardId: string) => {
      const card = finder.value.card(cardId);
      return card ? faceOfCard(card, finder.value) : null;
    },
    isSecret: (cardId: string) =>
      finder.value.card(cardId)?.kind === CARD_KINDS.SECRET,
    /** the player is the one who has to do something */
    isActive: () => client.value.isActive(),
    isBusy: () => isSending.value || client.value.isPlayingFx,
    refuse,
    /** Nothing else can be asked of the game until it has answered, but it doesn't always: it refuses what it can't do. */
    markSending: () => {
      isSending.value = true;
      window.clearTimeout(sendingTimer);
      sendingTimer = window.setTimeout(() => {
        isSending.value = false;
        // otherwise, that's done once everything has been shown
        refuse();
      }, NO_ANSWER);
    }
  };
};
export type LiveGame = ReturnType<typeof makeLiveGame>;
