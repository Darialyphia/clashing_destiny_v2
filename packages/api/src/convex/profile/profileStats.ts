import type { DeckFactionId } from '@game/engine/src/card/factions/factions';
import { GAME_RESULTS, type GameResult } from '../game/game.constants';

export type ProfileGameRecord = {
  result: GameResult;
  // null for games played before it was recorded
  factionId: DeckFactionId | null;
};

export type ProfileStats = {
  gamesPlayed: number;
  wins: number;
  // null before the first game
  winRate: number | null;
  mostPlayedFactionId: DeckFactionId | null;
};

// records are listed newest first
export const computeProfileStats = (records: ProfileGameRecord[]): ProfileStats => {
  const wins = records.filter(record => record.result === GAME_RESULTS.VICTORY).length;

  return {
    gamesPlayed: records.length,
    wins,
    winRate: records.length > 0 ? wins / records.length : null,
    mostPlayedFactionId: findMostPlayedFaction(records)
  };
};

// on a tie, the faction played most recently wins
const findMostPlayedFaction = (records: ProfileGameRecord[]) => {
  const gamesPerFaction = new Map<DeckFactionId, number>();
  for (const { factionId } of records) {
    if (!factionId) continue;
    gamesPerFaction.set(factionId, (gamesPerFaction.get(factionId) ?? 0) + 1);
  }

  let mostPlayed: DeckFactionId | null = null;
  // a Map iterates in insertion order, which is most recent first here
  for (const [factionId, games] of gamesPerFaction) {
    if (!mostPlayed || games > gamesPerFaction.get(mostPlayed)!) {
      mostPlayed = factionId;
    }
  }

  return mostPlayed;
};
