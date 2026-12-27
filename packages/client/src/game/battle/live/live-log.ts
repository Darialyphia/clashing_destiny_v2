import type { CardViewModel } from '@game/engine/src/client/view-models/card.model';
import type { BattleLogEntry } from '../../composables/useBattleLog';
import { useBattleLogCardVisibility } from '../../composables/useBattleLogCardVisibility';
import type { LogEntry, LogToken } from '../useBattleLog';
import { faceOfCard } from './live-face';
import type { LiveGame } from './live-game';

const TONES = { damage: 'damage', heal: 'heal', vp: 'points' } as const;

/** What has happened since the start of the game, for the board to show. */
export const useLiveLog = (
  game: LiveGame,
  entries: () => readonly BattleLogEntry[]
) => {
  const { resolve, isHidden } = useBattleLogCardVisibility();

  const faceOf = (card: CardViewModel) =>
    faceOfCard(toRaw(resolve(card)), game.find.value);

  return computed<LogEntry[]>(() =>
    entries()
      .filter(({ kind }) => kind !== 'marker')
      .map(entry => {
        const { subjectCard, playerId } = entry;
        const tokens = entry.tokens.map((token): LogToken => {
          if (token.kind === 'text') return token.text;
          if (token.kind === 'player') return token.player.name;
          if (token.kind === 'stat') {
            const { text, tone } = token;
            return tone === 'exp' ? text : { text, tone: TONES[tone] };
          }
          if (isHidden(token.card)) return 'a card';
          return {
            card: faceOf(token.card),
            side: game.sideOf(token.card.player.id)
          };
        });
        const isSubjectHidden = subjectCard
          ? isHidden(subjectCard)
          : entry.subjectCardId !== undefined;
        return {
          id: entry.id,
          turn: entry.turn,
          side: playerId ? game.sideOf(playerId) : null,
          icon: entry.icon ?? 'mdi:circle-small',
          tokens,
          isConsequence: entry.kind === 'consequence',
          subject: isSubjectHidden ? null : subjectCard && faceOf(subjectCard)
        };
      })
  );
};
