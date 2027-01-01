import type { DeckFactionId } from '@game/engine/src/card/factions/factions';
import { getDeckCardFoilEffectId } from '@game/engine/src/card/foil-effects';
import type { Nullable } from '@game/shared';
import type { CardReadRepository } from '../../card/repositories/card.repository';
import type { DeckDoc } from '../../deck/entities/deck.entity';
import type { DeckReadRepository } from '../../deck/repositories/deck.repository';
import type { UseCase } from '../../usecase';
import type { UserId } from '../../users/entities/user.entity';
import type { UserReadRepository } from '../../users/repositories/user.repository';
import { AppError } from '../../utils/error';
import type { GameId } from '../entities/game.entity';
import type { GamePlayerDoc, GamePlayerId } from '../entities/gamePlayer.entity';
import type { GameOverReason } from '@game/engine/src/game/game.enums';
import type { GameStatus, GameType } from '../game.constants';
import type { GameReadRepository } from '../repositories/game.repository';
import type { GamePlayerReadRepository } from '../repositories/gamePlayer.repository';

export type GetGameInfosInput = {
  gameId: GameId;
};

export type GetGameInfosOutput = {
  id: GameId;
  seed: string;
  winnerId: Nullable<UserId>;
  status: GameStatus;
  // undefined for games created before it was recorded
  type: GameType | undefined;
  // set once the game is finished, undefined for games finished before it was recorded
  endReason: GameOverReason | undefined;
  players: Array<{
    id: GamePlayerId;
    // null until the game is rewarded, and for games that aren't (lobby, friendly...)
    goldRewards: {
      victory: number;
      participation: number;
      dailyCapReached: boolean;
    } | null;
    // null until the game is rated, and for games that aren't (lobby, friendly, draws...)
    mmr: { before: number; after: number } | null;
    user: {
      id: UserId;
      username: string;
      slug: string;
      deck: {
        cards: Array<{
          blueprintId: string;
          isFoil: boolean;
          // null for the default one
          foilEffectId: string | null;
        }>;
        // legacy decks may have none: no card is then Off-faction
        factionId: DeckFactionId | null;
        // null for the default one
        cardSkinId: string | null;
        // null for the default one
        boardSkinId: string | null;
      };
    };
  }>;
  options: {
    disableTurnTimers: boolean;
    teachingMode: boolean;
    omniscientSpectators?: boolean;
  };
};
export class GetGameInfosUseCase
  implements UseCase<GetGameInfosInput, GetGameInfosOutput>
{
  static INJECTION_KEY = 'getGameInfosUsecase' as const;

  constructor(
    private ctx: {
      gameReadRepo: GameReadRepository;
      gamePlayerReadRepo: GamePlayerReadRepository;
      userReadRepo: UserReadRepository;
      deckReadRepo: DeckReadRepository;
      cardReadRepo: CardReadRepository;
    }
  ) {}

  async execute(input: GetGameInfosInput): Promise<GetGameInfosOutput> {
    const game = await this.validateAndFetchGame(input.gameId);
    const players = await this.fetchGamePlayers(input.gameId);
    const playersWithUserAndDeck = await this.buildPlayersWithUserAndDeck(players);

    return {
      id: game._id,
      seed: game.seed,
      players: playersWithUserAndDeck,
      winnerId: game.winnerId,
      status: game.status,
      type: game.type,
      endReason: game.endReason,
      options: game.options
    };
  }

  private async validateAndFetchGame(gameId: GameId) {
    const game = await this.ctx.gameReadRepo.getById(gameId);
    if (!game) throw new AppError('Game not found');
    return game;
  }

  private async fetchGamePlayers(gameId: GameId) {
    return await this.ctx.gamePlayerReadRepo.byGameId(gameId);
  }

  private async buildPlayersWithUserAndDeck(players: GamePlayerDoc[]) {
    return await Promise.all(
      players.map(async player => await this.buildPlayerWithUserAndDeck(player))
    );
  }

  private async buildPlayerWithUserAndDeck(player: GamePlayerDoc) {
    const user = await this.ctx.userReadRepo.getById(player.userId);
    if (!user) throw new AppError('User not found');

    const deck = await this.ctx.deckReadRepo.getById(player.deckId);
    if (!deck) throw new AppError('Deck not found');

    const cards = await this.buildDeckCards(deck);
    return {
      id: player._id,
      goldRewards: player.goldRewards ?? null,
      mmr:
        player.mmrBefore !== undefined && player.mmrAfter !== undefined
          ? { before: player.mmrBefore, after: player.mmrAfter }
          : null,
      user: {
        id: user._id,
        username: user.username,
        slug: user.slug,
        deck: {
          cards,
          factionId: deck.factionId ?? null,
          cardSkinId: deck.cardSkinId ?? null,
          boardSkinId: deck.boardSkinId ?? null
        }
      }
    };
  }

  private async buildDeckCards(deck: DeckDoc) {
    const cardPromises = deck.cards.map(async deckCard => {
      const card = await this.ctx.cardReadRepo.getById(deckCard.cardId);
      return Array.from({ length: deckCard.copies }).map(() => ({
        blueprintId: card!.blueprintId,
        isFoil: card!.isFoil,
        foilEffectId: getDeckCardFoilEffectId(deck, deckCard)
      }));
    });

    const cards = await Promise.all(cardPromises);
    return cards.flat();
  }
}
