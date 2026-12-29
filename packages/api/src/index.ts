import { api } from './convex/_generated/api';

export { api };
export type { SessionId } from './convex/auth/entities/session.entity';
export { PASSWORD_MIN_LENGTH, PASSWORD_MAX_LENGTH } from './convex/auth/auth.constants';
export { USERNAME_MAX_LENGTH, USERNAME_MIN_LENGTH } from './convex/users/username';
export type { DeckId } from './convex/deck/entities/deck.entity';
export type { CardId } from './convex/card/entities/card.entity';
export type { BoosterPackId } from './convex/card/entities/booster-pack.entity';
export {
  BOOSTER_PACKS_CATALOG,
  type BoosterPackCatalogEntry,
  CRAFTING_COST_PER_RARITY,
  DECRAFTING_REWARD_PER_RARITY,
  FOIL_DECRAFTING_REWARD_MULTIPLIER,
  FOIL_CRAFTING_COST_MULTIPLIER
} from './convex/card/card.constants';
export type { MatchmakingId } from './convex/matchmaking/entities/matchmaking.entity';
export type { UserId } from './convex/users/entities/user.entity';
export {
  GAME_STATUS,
  type GameStatus,
  GAME_TYPES,
  type GameType,
  GAME_RESULTS,
  type GameResult
} from './convex/game/game.constants';
export type { GameId } from './convex/game/entities/game.entity';
export type { ReplayStorageId } from './convex/game/repositories/gameReplay.repository';
export {
  LOBBY_STATUS,
  LOBBY_USER_ROLES,
  MAX_PLAYERS_PER_LOBBY,
  type LobbyUserRole
} from './convex/lobby/lobby.constants';
export type { LobbyId } from './convex/lobby/entities/lobby.entity';
export { LOBBY_MESSAGE_MAX_LENGTH } from './convex/lobby/lobbyChat';
export type { LobbyMessage } from './convex/lobby/usecases/getLobbyMessages.usecase';
export type { GetLobbyByIdOutput as LobbyDetails } from './convex/lobby/usecases/getLobbyById.usecase';
export { type GetGameInfosOutput as GameInfos } from './convex/game/usecases/getGameInfos.usecase';
export type { SpectatorPerspective } from './convex/game/services/spectatorAccess.service';
export {
  GIFT_KINDS,
  type GiftKind,
  GIFT_STATES,
  type GiftState
} from './convex/gift/gift.constants';
export type { WalletId } from './convex/currency/entities/wallet.entity';
export type { TransactionId } from './convex/currency/entities/transaction.entity';
export type { CurrencyTransaction } from './convex/currency/entities/transaction.entity';
export {
  CURRENCY_SOURCES,
  CURRENCY_TYPES,
  CURRENCY_REWARDS,
  type CurrencySource,
  type CurrencyType
} from './convex/currency/currency.constants';
export type { OpenBoosterPackOutput } from './convex/card/usecases/openBoosterPack.usecase';
export type { RerollBoosterPackCardOutput } from './convex/card/usecases/rerollBoosterPackCard.usecase';
export { COSMETIC_KINDS, type CosmeticKind } from './convex/cosmetic/cosmetic.constants';
export {
  canUseEmote,
  EMOTE_IDS,
  type EmoteId,
  GAME_EMOTE_RATE_LIMIT
} from './convex/cosmetic/emotes';
export type { OwnedCosmetic } from './convex/cosmetic/cosmetic.constants';
export { isOverRateLimit } from './convex/utils/rateLimit';
export { SHOP_CATEGORIES, type ShopCategory } from './convex/shop/shop.constants';
export { type ShopOffer } from './convex/shop/catalog';
export type { GetCatalogByCategoryOutput } from './convex/shop/usecases/getCatalogByCategory.usecase';
export { FRIEND_MESSAGE_MAX_LENGTH } from './convex/friend/conversation';
export type { GetFriendlyChallengesOutput as FriendlyChallenges } from './convex/friend/usecases/getFriendlyChallenges.usecase';
export type { GetFriendsOutput as Friends } from './convex/friend/usecases/getFriends.usecase';
export type { ConversationMessage } from './convex/friend/usecases/getConversation.usecase';
export {
  TUTORIAL_MISSION_IDS,
  type TutorialMissionId
} from './convex/tutorial/tutorial.constants';
export type { PremiumPack } from './convex/stripe';
export {
  premiumMonetaryValue,
  premiumReferencePack
} from './convex/currency/premiumValue';
export type { GetProfileOutput as Profile } from './convex/profile/usecases/getProfile.usecase';
export type { MatchHistoryEntry } from './convex/profile/usecases/getMatchHistory.usecase';
export type {
  CardChange,
  NewCard,
  GetRecentCardChangesOutput as RecentCardChanges
} from './convex/balance/usecases/getRecentCardChanges.usecase';
export { ONLINE_ROOM_ID } from './convex/presence/presence.constants';
export {
  FEATURE_FLAGS,
  type FeatureFlag
} from './convex/featureFlag/featureFlag.constants';
export {
  CARD_DESIGN_NAME_MAX_LENGTH,
  CARD_DESIGN_RARITIES,
  CARD_DESIGN_RAW_TEXT_MAX_LENGTH,
  CARD_DESIGN_STAT_MAX,
  CARD_DESIGN_TEXT_MAX_LENGTH,
  CONTEST_REWARDED_PLACES,
  CONTEST_STATES,
  CONTEST_VOTES_PER_PLAYER,
  type ContestState
} from './convex/contest/contest.constants';
export type { CardDesign } from './convex/contest/contest.schemas';
export { getCardDesignProblem } from './convex/contest/cardDesign';
export { stripCardTags, toSafeCardText } from './convex/contest/cardText';
export type { ContestSubmission } from './convex/contest/usecases/getContestSubmissions.usecase';
export type { ContestResult } from './convex/contest/usecases/getContestStandings.usecase';
