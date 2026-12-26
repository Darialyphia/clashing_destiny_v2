import {
  GAME_RESULTS,
  GAME_TYPES,
  type GameResult,
  type GameType
} from '@game/api';
import {
  computeProfileStats,
  type ProfileStats
} from '@game/api/src/convex/profile/profileStats';
import {
  FACTION_IDS,
  type DeckFactionId
} from '@game/engine/src/card/factions/factions';
import type { CardBlueprint } from '@game/engine/src/card/card-blueprint';
import { CARD_KINDS } from '@game/engine/src/card/card.enums';
import { POOL } from './prototypeCollection';
import { PLAYER } from './prototypeData';

// Everyone the made-up player can meet, and the games they played. The stats are computed by the game's own
// code, from made-up games that are the same on every load.

export type Player = {
  name: string;
  avatar: string;
  mmr: number;
  /** what they play most of the time */
  favorite: DeckFactionId;
  gamesPlayed: number;
};
export type Game = {
  id: string;
  type: GameType;
  result: GameResult;
  factionId: DeckFactionId;
  opponent: { name: string; factionId: DeckFactionId; isDeleted: boolean };
  /** only matchmaking changes it */
  mmr: { before: number; after: number } | null;
  finishedAt: number;
  hasReplay: boolean;
};

export type PlayedCard = { card: CardBlueprint; plays: number };

const { LYONAR, SONGHAI, VETRUVIAN, ABYSSIAN, MAGMAR } = FACTION_IDS;
const FACTIONS_PLAYED = [LYONAR, SONGHAI, VETRUVIAN, ABYSSIAN, MAGMAR];

const player = (
  name: string,
  avatar: string,
  mmr: number,
  favorite: DeckFactionId,
  gamesPlayed: number
): Player => ({ name, avatar, mmr, favorite, gamesPlayed });

const PLAYERS = reactive([
  player(PLAYER.name, PLAYER.avatar, 1284, LYONAR, 64),
  // friends
  player('Mirelle', 'erina', 1342, VETRUVIAN, 118),
  player('Oskar', 'kaleos', 1267, SONGHAI, 87),
  player('Tamsin', 'zirix', 1198, ABYSSIAN, 41),
  player('Bastian', 'argeon', 1221, MAGMAR, 29),
  // seen in the lobbies
  player('Perrin', 'erina', 1176, LYONAR, 6),
  player('Ilya', 'kaleos', 1310, SONGHAI, 95),
  player('Renn', 'zirix', 1255, VETRUVIAN, 52),
  player('Isolde', 'erina', 1239, ABYSSIAN, 38),
  player('Hugo', 'argeon', 1200, LYONAR, 0),
  player('Corvin', 'zirix', 1325, ABYSSIAN, 73),
  player('Sefa', 'zirix', 1213, MAGMAR, 22),
  // met in matchmaking
  player('Vesna', 'erina', 1291, SONGHAI, 60),
  player('Odalys', 'zirix', 1273, VETRUVIAN, 48),
  player('Marek', 'argeon', 1248, LYONAR, 81),
  player('Junia', 'erina', 1306, ABYSSIAN, 104),
  player('Thorne', 'kaleos', 1259, SONGHAI, 35),
  player('Quill', 'argeon', 1282, MAGMAR, 57)
]);

export const findPlayer = (name: string) => {
  const searched = name.trim().toLowerCase();
  return PLAYERS.find(({ name }) => name.toLowerCase() === searched);
};

const MMR_GAP = 60;
/** who the matchmaking can find for a player */
export const opponentsNear = ({ name, mmr }: Player) =>
  PLAYERS.filter(
    other =>
      other.name !== name &&
      other.gamesPlayed > 0 &&
      Math.abs(other.mmr - mmr) < MMR_GAP
  );

const createRandom = (seed: string) => {
  let state = 11;
  for (const char of seed) state = (state * 31 + char.charCodeAt(0)) | 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

const HOUR = 60 * 60 * 1000;
const loadedAt = Date.now();

/** newest first, like the game lists them */
const playGames = ({ name, mmr, favorite, gamesPlayed }: Player): Game[] => {
  const random = createRandom(name);
  const pick = <T>(items: T[]) => items[Math.floor(random() * items.length)];
  const opponents = PLAYERS.filter(
    other => other.name !== name && other.gamesPlayed
  );

  let rating = mmr;
  let finishedAt = loadedAt - random() * 2 * HOUR;
  return Array.from({ length: gamesPlayed }, (_, index) => {
    const roll = random();
    const type =
      roll < 0.78
        ? GAME_TYPES.MATCHMAKING
        : roll < 0.9
          ? GAME_TYPES.FRIENDLY_CHALLENGE
          : GAME_TYPES.LOBBY;
    const luck = random();
    const result =
      luck < 0.53
        ? GAME_RESULTS.VICTORY
        : luck < 0.98
          ? GAME_RESULTS.DEFEAT
          : GAME_RESULTS.DRAW;

    let change: Game['mmr'] = null;
    if (type === GAME_TYPES.MATCHMAKING) {
      const stake = 11 + Math.floor(random() * 9);
      const delta =
        result === GAME_RESULTS.DRAW
          ? 1
          : result === GAME_RESULTS.VICTORY
            ? stake
            : -stake;
      change = { before: rating - delta, after: rating };
      rating -= delta;
    }

    const opponent = pick(opponents);
    const isDeleted = index % 17 === 9;
    const game: Game = {
      id: `${name}-${index}`,
      type,
      result,
      factionId: random() < 0.62 ? favorite : pick(FACTIONS_PLAYED),
      opponent: {
        name: isDeleted ? 'Deleted player' : opponent.name,
        factionId: random() < 0.62 ? opponent.favorite : pick(FACTIONS_PLAYED),
        isDeleted
      },
      mmr: change,
      finishedAt,
      hasReplay: index % 13 !== 6
    };
    // a few games in a row, then nothing for a while
    finishedAt -= (random() < 0.6 ? 0.3 + random() : 9 + random() * 40) * HOUR;
    return game;
  });
};

const histories = new Map<string, Game[]>();
export const gamesOf = (player: Player): Game[] => {
  if (!histories.has(player.name)) {
    histories.set(player.name, playGames(player));
  }
  return histories.get(player.name)!;
};
export const statsOf = (player: Player): ProfileStats =>
  computeProfileStats(gamesOf(player));

const PODIUM_SIZE = 3;
/**
 * The cards they played the most, the first one first. The game doesn't record this yet: here they are cards of
 * their faction, mostly minions and cheap ones, like in a real deck.
 */
export const mostPlayedCards = ({
  name,
  favorite,
  gamesPlayed
}: Player): PlayedCard[] => {
  if (!gamesPlayed) return [];
  const random = createRandom(`${name}-cards`);
  let plays = gamesPlayed * (1.2 + random() * 0.4);
  // a location is in play from the start
  return POOL.filter(
    card => card.factionId === favorite && card.kind !== CARD_KINDS.LOCATION
  )
    .map(card => ({
      card,
      appeal:
        random() *
        (9 - (card.manaCost ?? 0)) *
        (card.kind === CARD_KINDS.MINION ? 1.4 : 1)
    }))
    .sort((a, b) => b.appeal - a.appeal)
    .slice(0, PODIUM_SIZE)
    .map(({ card }) => {
      const played = { card, plays: Math.max(1, Math.round(plays)) };
      plays *= 0.76 + random() * 0.16;
      return played;
    });
};
