import type { Ref } from 'vue';
import { sample } from 'lodash-es';
import {
  GAME_RESULTS,
  GAME_STATUS,
  GAME_TYPES,
  type GameResult
} from '@game/api';
import { GAME_REWARDS_LIMITS } from '@game/api/src/convex/currency/currency.constants';
import { computeGameRewards } from '@game/api/src/convex/currency/gameRewards';
import {
  computeGameRatings,
  type Rating
} from '@game/api/src/convex/game/gameRatings';
import type { UserId } from '@game/api/src/convex/users/entities/user.entity';
import type { DeckFactionId } from '@game/engine/src/card/factions/factions';
import { defaultConfig } from '@game/engine/src/config';
import {
  GAME_OVER_REASONS,
  type GameOverReason
} from '@game/engine/src/game/game.enums';
import type { Deck } from './prototypeCollection';
import { PLAYER } from './prototypeData';
import {
  findPlayer,
  gamesOf,
  opponentsNear,
  type Game
} from './prototypePlayers';
import type { Side } from './prototypeSetup';

// The game that nobody plays: who meets, and how it ends. The turns are made up within the rules of the engine,
// what they give is computed by the game's own code.

export type BattleKind =
  | 'matchmaking'
  | 'lobby'
  | 'solo'
  | 'sandbox'
  | 'watch'
  | 'replay';
/** who fights, when it is not up to the matchmaking */
export type Duel = {
  kind: BattleKind;
  left: string;
  right: string;
  isWatched: boolean;
  /** what they play, when it is known */
  decks?: [Deck, Deck];
  factions?: [string, string];
  /** who takes the first turn */
  starter?: Side;
};
export type Fighter = { name: string; deck: Deck };
/** The player is on the left, unless they only watch. */
export type Matchup = {
  kind: BattleKind;
  fighters: [Fighter, Fighter];
  isWatched: boolean;
  starter?: Side;
};

/** a battlefield won at the end of a turn */
export type Point = { turn: number; side: Side };
type Turns = { points: Point[]; count: number; reason: GameOverReason };
export type GoldGain = {
  victory: number;
  participation: number;
  isCapped: boolean;
  /** the games that gave gold today, with this one */
  rewardedToday: number;
};
export type FinishedGame = Turns & {
  id: number;
  /** null for a draw */
  winner: Side | null;
  score: [number, number];
  gold: GoldGain | null;
  mmr: { before: number; after: number } | null;
};

/** how the next game ends: only the prototype lets it be chosen */
export const ENDINGS = [
  { id: 'victory', label: 'Victory', winner: 0 },
  { id: 'defeat', label: 'Defeat', winner: 1 },
  { id: 'draw', label: 'Draw', winner: null },
  { id: 'they-surrender', label: 'They surrender', winner: 0 },
  { id: 'i-surrender', label: 'You surrender', winner: 1 },
  { id: 'capped', label: 'Victory, daily limit reached', winner: 0 }
] as const satisfies { id: string; label: string; winner: Side | null }[];
export type EndingId = (typeof ENDINGS)[number]['id'];

const { VICTORY_POINTS_TO_WIN, MAX_TURNS } = defaultConfig;
const BATTLEFIELDS = 2;
/** how often nobody wins a battlefield */
const TIE_RATE = 0.16;

const scoreOf = (points: Point[]): [number, number] => [
  points.filter(({ side }) => side === 0).length,
  points.filter(({ side }) => side === 1).length
];

const playTurns = (isSurrender: boolean): Turns => {
  const points: Point[] = [];
  const lastTurn = isSurrender ? 3 + Math.floor(Math.random() * 3) : MAX_TURNS;
  for (let turn = 1; turn <= lastTurn; turn++) {
    // they give up during the turn, before it scores
    if (isSurrender && turn === lastTurn) break;
    for (let i = 0; i < BATTLEFIELDS; i++) {
      if (Math.random() < TIE_RATE) continue;
      points.push({ turn, side: Math.random() < 0.5 ? 0 : 1 });
    }
    if (Math.max(...scoreOf(points)) >= VICTORY_POINTS_TO_WIN) {
      return { points, count: turn, reason: GAME_OVER_REASONS.VICTORY_POINTS };
    }
  }
  return {
    points,
    count: lastTurn,
    reason: isSurrender
      ? GAME_OVER_REASONS.SURRENDER
      : GAME_OVER_REASONS.TURN_LIMIT
  };
};
const leaderOf = ({ points, reason }: Turns): Side | null => {
  const [left, right] = scoreOf(points);
  // reaching the goal on the same turn is a draw, whoever goes past it
  const isShared =
    reason === GAME_OVER_REASONS.VICTORY_POINTS &&
    Math.min(left, right) >= VICTORY_POINTS_TO_WIN;
  if (isShared || left === right) return null;
  return left > right ? 0 : 1;
};
/** plays games until one ends as asked */
const playUntil = (winner: Side | null, isSurrender: boolean): Turns => {
  for (;;) {
    const turns = playTurns(isSurrender);
    const isGivenUp = turns.reason === GAME_OVER_REASONS.SURRENDER;
    if (leaderOf(turns) !== winner || isGivenUp !== isSurrender) continue;
    // the point that wins the game is shown last
    const byTurn = turns.points.map((point, index) => ({ point, index }));
    byTurn.sort(
      (a, b) =>
        a.point.turn - b.point.turn ||
        Number(a.point.side === winner) - Number(b.point.side === winner) ||
        a.index - b.index
    );
    return { ...turns, points: byTurn.map(({ point }) => point) };
  }
};

const USERS = ['left', 'right'] as unknown as [UserId, UserId];
/** how sure the rating of someone who plays often is */
const SETTLED = { deviation: 62, volatility: 0.06 };
const ratingOf = (name: string): Rating => ({
  mmr: findPlayer(name)?.mmr ?? 1200,
  ...SETTLED
});

type Options = {
  decks: Ref<Deck[]>;
  /** the deck Play starts with */
  deck: Ref<Deck>;
  wallet: { gold: number };
  isFriend: (name: string) => boolean;
};

export const createBattle = ({ decks, deck, wallet, isFriend }: Options) => {
  const matchup = shallowRef<Matchup | null>(null);
  const finished = shallowRef<FinishedGame | null>(null);
  const endingId = ref<EndingId>('victory');
  const rewardedToday = ref(6);
  let nextId = 0;
  /** takes back what the game gave: the same game can be ended in several ways */
  let undo: (() => void) | null = null;

  const pickDecks = (duel: Duel): [Deck, Deck] => {
    if (duel.decks) return duel.decks;
    const others = decks.value.filter(({ id }) => id !== deck.value.id);
    const pick = (faction?: string) => {
      const played = others.filter(
        other => !faction || other.faction === faction.toLowerCase()
      );
      const picked = sample(played.length ? played : others);
      if (!picked) return deck.value;
      others.splice(others.indexOf(picked), 1);
      return picked;
    };
    return [
      duel.isWatched ? pick(duel.factions?.[0]) : deck.value,
      pick(duel.factions?.[1])
    ];
  };
  const findOpponent = (): Duel => {
    const me = findPlayer(PLAYER.name)!;
    const opponent = sample(
      opponentsNear(me).filter(({ name }) => !isFriend(name))
    )!;
    return {
      kind: 'matchmaking',
      left: me.name,
      right: opponent.name,
      isWatched: false,
      factions: [deck.value.faction, opponent.favorite]
    };
  };

  /** two players meet: the ones of the duel, or whoever the matchmaking finds */
  const meet = (duel: Duel = findOpponent()) => {
    const [left, right] = pickDecks(duel);
    undo = null;
    finished.value = null;
    matchup.value = {
      kind: duel.kind,
      fighters: [
        { name: duel.left, deck: left },
        { name: duel.right, deck: right }
      ],
      isWatched: duel.isWatched,
      starter: duel.starter
    };
  };

  const rewardsOf = (winner: Side | null, turns: number, isCapped: boolean) => {
    const winnerId = winner === null ? null : USERS[winner];
    const [reward] = computeGameRewards({
      type: GAME_TYPES.MATCHMAKING,
      status: GAME_STATUS.FINISHED,
      winnerId,
      elapsedTurns: turns,
      players: USERS.map(userId => ({
        userId,
        rewardedGamesToday: isCapped
          ? GAME_REWARDS_LIMITS.DAILY_GAMES_CAP
          : rewardedToday.value
      }))
    });
    const [rating] = computeGameRatings({
      type: GAME_TYPES.MATCHMAKING,
      status: GAME_STATUS.FINISHED,
      winnerId,
      players: matchup.value!.fighters.map(({ name }, side) => ({
        userId: USERS[side],
        rating: ratingOf(name)
      }))
    });
    return {
      gold: reward && {
        victory: reward.victoryGold,
        participation: reward.participationGold,
        isCapped: reward.dailyCapReached,
        rewardedToday: isCapped
          ? GAME_REWARDS_LIMITS.DAILY_GAMES_CAP
          : rewardedToday.value + 1
      },
      mmr: rating && {
        before: Math.round(rating.before.mmr),
        after: Math.round(rating.after.mmr)
      }
    };
  };

  /** the player gets what they won, and the game goes in their history */
  const record = ({ id, winner, gold, mmr }: FinishedGame) => {
    const { kind, fighters } = matchup.value!;
    const me = findPlayer(PLAYER.name)!;
    const history = gamesOf(me);
    const result: GameResult =
      winner === null
        ? GAME_RESULTS.DRAW
        : winner === 0
          ? GAME_RESULTS.VICTORY
          : GAME_RESULTS.DEFEAT;
    const entry: Game = {
      id: `played-${id}`,
      type: kind === 'lobby' ? GAME_TYPES.LOBBY : GAME_TYPES.MATCHMAKING,
      result,
      factionId: fighters[0].deck.faction.toUpperCase() as DeckFactionId,
      opponent: {
        name: fighters[1].name,
        factionId: fighters[1].deck.faction.toUpperCase() as DeckFactionId,
        isDeleted: false
      },
      mmr,
      finishedAt: Date.now(),
      hasReplay: true
    };
    history.unshift(entry);

    const earned = gold ? gold.victory + gold.participation : 0;
    const isRewarded = !!gold && !gold.isCapped;
    wallet.gold += earned;
    if (isRewarded) rewardedToday.value++;
    if (mmr) me.mmr = mmr.after;
    undo = () => {
      history.splice(history.indexOf(entry), 1);
      wallet.gold -= earned;
      if (isRewarded) rewardedToday.value--;
      if (mmr) me.mmr = mmr.before;
    };
  };

  const end = (id: EndingId = endingId.value) => {
    if (!matchup.value) return;
    undo?.();
    undo = null;
    endingId.value = id;
    const { winner } = ENDINGS.find(ending => ending.id === id)!;
    const isSurrender = id === 'they-surrender' || id === 'i-surrender';
    const turns = playUntil(winner, isSurrender);
    const { kind, isWatched } = matchup.value;
    const { gold, mmr } =
      kind === 'matchmaking'
        ? rewardsOf(winner, turns.count, id === 'capped')
        : { gold: null, mmr: null };
    const game: FinishedGame = {
      ...turns,
      id: nextId++,
      winner,
      score: scoreOf(turns.points),
      gold: gold ?? null,
      mmr: mmr ?? null
    };
    if (!isWatched && (kind === 'matchmaking' || kind === 'lobby')) {
      record(game);
    }
    finished.value = game;
  };

  const clear = () => {
    undo = null;
    matchup.value = null;
    finished.value = null;
  };

  return { matchup, finished, endingId, meet, end, clear };
};
