import type { GameReplay } from '@game/engine/src/game/replay';
import type { PlayerOptions } from '@game/engine/src/player/player.entity';
import { getDeckCardFoilEffectId } from '@game/engine/src/card/foil-effects';
import type { UserDeck } from '@/card/composables/useDecks';
import type { AIGameOptions } from '@/game/composables/useAIGame';
import type { Fighters } from './game/fighters';

/** A game that runs on this device. */
export type LocalMatch = { fighters: Fighters } & (
  | { kind: 'solo'; options: AIGameOptions }
  | { kind: 'sandbox'; players: [PlayerOptions, PlayerOptions] }
  | { kind: 'watch'; replay: GameReplay }
);

/** What the match page shows: it is outside of the shell, which scales the whole page. */
export const localMatch = shallowRef<LocalMatch | null>(null);

export const makePlayer = (
  id: string,
  name: string,
  deck: UserDeck
): PlayerOptions => ({
  id,
  name,
  deck: {
    cards: deck.cards.flatMap(card =>
      Array.from({ length: card.copies }, () => ({
        blueprintId: card.blueprintId,
        isFoil: card.isFoil,
        foilEffectId: getDeckCardFoilEffectId(deck, card)
      }))
    ),
    factionId: deck.factionId,
    cardSkinId: deck.cardSkinId,
    boardSkinId: deck.boardSkinId
  }
});

export const makeSeed = (prefix: string) =>
  `${prefix}-${Math.random().toString(36).substring(2, 15)}`;
