import { isMinion } from '../../card/card-utils';
import type { AnyCard } from '../../card/entities/card.entity';
import type { Game } from '../../game/game';
import { GAME_PHASES } from '../../game/game.enums';
import { GAME_EVENTS } from '../../game/game.events';
import type { DecisionRecord } from './llm-player';
import { emptyUsage, type TokenUsage } from './models';

type PlayerTurnStats = {
  victoryPoints: number;
  influence: { left: number; right: number };
  unspentMana: number;
};

export type TurnStats = { turn: number; players: Record<string, PlayerTurnStats> };

export type CardStats = {
  played: number;
  scored: number;
  // gained through Score actions
  influence: number;
  attacks: number;
  died: number;
};

export type GameStats = {
  turns: TurnStats[];
  cards: Record<string, Record<string, CardStats>>;
};

const makeCardStats = (): CardStats => ({
  played: 0,
  scored: 0,
  influence: 0,
  attacks: 0,
  died: 0
});

export const trackGameStats = (game: Game, playerIds: readonly string[]): GameStats => {
  const stats: GameStats = {
    turns: [],
    cards: Object.fromEntries(playerIds.map(id => [id, {}]))
  };
  const ofCard = (card: AnyCard) => {
    const cards = stats.cards[card.player.id];
    return (cards[card.blueprint.id] ??= makeCardStats());
  };

  game.on(GAME_EVENTS.CARD_AFTER_PLAY, ({ data: { card } }) => {
    // locations are played by the rotation
    if (card.isPlayedFromHand) ofCard(card).played++;
  });
  game.on(GAME_EVENTS.AFTER_SCORE, ({ data: { card } }) => {
    const cardStats = ofCard(card);
    cardStats.scored++;
    if (isMinion(card)) cardStats.influence += card.commandment;
  });
  game.on(GAME_EVENTS.AFTER_DECLARE_ATTACK_TARGET, ({ data: { attacker } }) => {
    ofCard(attacker).attacks++;
  });
  game.on(GAME_EVENTS.CARD_AFTER_DESTROY, ({ data: { card } }) => {
    ofCard(card).died++;
  });

  // influence and mana are read when the turn ends, VP once they have been awarded
  game.on(GAME_EVENTS.BEFORE_CHANGE_PHASE, ({ data: { from, to } }) => {
    if (to === GAME_PHASES.END) {
      stats.turns.push({
        turn: game.turnSystem.elapsedTurns + 1,
        players: Object.fromEntries(
          game.playerSystem.players.map(player => [
            player.id,
            {
              victoryPoints: player.victoryPoints,
              influence: {
                left: player.boardSide.leftBattlefield.commandmentScore,
                right: player.boardSide.rightBattlefield.commandmentScore
              },
              unspentMana: player.mana
            }
          ])
        )
      });
    }
    if (from === GAME_PHASES.END) {
      const lastTurn = stats.turns.at(-1);
      for (const player of game.playerSystem.players) {
        if (lastTurn) lastTurn.players[player.id].victoryPoints = player.victoryPoints;
      }
    }
  });

  return stats;
};

export type LlmStats = {
  calls: number;
  fallbacks: number;
  // among the answers of the LLM, fallbacks excluded
  disagreementsWithHeuristic: number;
  usage: TokenUsage;
  cost: number;
  averageDurationMs: number;
};

export const summarizeDecisions = (records: DecisionRecord[]): LlmStats => {
  const usage = emptyUsage();
  for (const record of records) {
    usage.input += record.usage.input;
    usage.cacheWrite += record.usage.cacheWrite;
    usage.cacheRead += record.usage.cacheRead;
    usage.output += record.usage.output;
  }
  const sum = (getValue: (record: DecisionRecord) => number) =>
    records.reduce((total, record) => total + getValue(record), 0);
  return {
    calls: records.length,
    fallbacks: records.filter(record => record.fallbackReason).length,
    disagreementsWithHeuristic: records.filter(
      record => !record.fallbackReason && !record.agreesWithHeuristic
    ).length,
    usage,
    cost: sum(record => record.cost),
    averageDurationMs: records.length
      ? Math.round(sum(record => record.durationMs) / records.length)
      : 0
  };
};
