import { asClass } from 'awilix';
import {
  FriendRequestReadRepository,
  FriendRequestRepository
} from './repositories/friendRequest.repository';
import { FriendRequestMapper } from './mappers/friendRequest.mapper';
import { FriendlyChallengeMapper } from './mappers/friendlyChallenge.mapper';
import {
  FriendlyChallengeReadRepository,
  FriendlyChallengeRepository
} from './repositories/friendlyChallenge.repository';
import { DeclineFriendRequestUseCase } from './usecases/declineFriendRequest.usecase';
import { GetFriendsUseCase } from './usecases/getFriends.usecase';
import { MarkFriendRequestAsSeenUseCase } from './usecases/markFriendRequestAsSeen.usecase';
import { GetPendingRequestsUseCase } from './usecases/getPendingRequests.usecase';
import { SendFriendRequestUseCase } from './usecases/sendFriendRequest.usecase';
import { AcceptFriendRequestUseCase } from './usecases/acceptFriendRequest.usecase';
import { SendFriendlyChallengeRequestUseCase } from './usecases/sendFriendlyChallengeRequest.usecase';
import { CancelFriendlyChallengeRequestUseCase } from './usecases/cancelFriendlyChallengeRequest.usecase';
import { AcceptFriendlyChallengeUseCase } from './usecases/acceptFriendlyChallenge.usecase';
import { DeclineFriendlyChallengeUseCase } from './usecases/declineFriendlyChallenge.usecase';
import { ClearAllPendingChallengesUseCase } from './usecases/clearAllPendingChallenges.usecase';
import { RemoveFriendUseCase } from './usecases/removeFriend.usecase';
import { AcknowledgeDeclinedChallengeUseCase } from './usecases/acknowledgeDeclinedChallenge.usecase';
import { GetFriendlyChallengesUseCase } from './usecases/getFriendlyChallenges.usecase';
import { SendFriendMessageUseCase } from './usecases/sendFriendMessage.usecase';
import { GetConversationUseCase } from './usecases/getConversation.usecase';
import { MarkConversationAsReadUseCase } from './usecases/markConversationAsRead.usecase';
import {
  FriendMessageReadRepository,
  FriendMessageRepository
} from './repositories/friendMessage.repository';
import {
  PlayerBlockReadRepository,
  PlayerBlockRepository
} from './repositories/playerBlock.repository';
import { BlockPlayerUseCase } from './usecases/blockPlayer.usecase';
import { UnblockPlayerUseCase } from './usecases/unblockPlayer.usecase';
import { GetBlockedPlayersUseCase } from './usecases/getBlockedPlayers.usecase';
import { PlayerAvailabilityService } from './services/playerAvailability.service';
import { FriendSubscribers } from './friend.subscribers';
import type { DependenciesMap } from '../shared/container';

export const queryDependencies = {
  [FriendRequestReadRepository.INJECTION_KEY]: {
    resolver: asClass(FriendRequestReadRepository)
  },
  [FriendlyChallengeReadRepository.INJECTION_KEY]: {
    resolver: asClass(FriendlyChallengeReadRepository)
  },
  [FriendRequestMapper.INJECTION_KEY]: { resolver: asClass(FriendRequestMapper) },
  [FriendlyChallengeMapper.INJECTION_KEY]: {
    resolver: asClass(FriendlyChallengeMapper)
  },
  [GetFriendsUseCase.INJECTION_KEY]: { resolver: asClass(GetFriendsUseCase) },
  [GetPendingRequestsUseCase.INJECTION_KEY]: {
    resolver: asClass(GetPendingRequestsUseCase)
  },
  [FriendMessageReadRepository.INJECTION_KEY]: {
    resolver: asClass(FriendMessageReadRepository)
  },
  [GetFriendlyChallengesUseCase.INJECTION_KEY]: {
    resolver: asClass(GetFriendlyChallengesUseCase)
  },
  [GetConversationUseCase.INJECTION_KEY]: {
    resolver: asClass(GetConversationUseCase)
  },
  [PlayerBlockReadRepository.INJECTION_KEY]: {
    resolver: asClass(PlayerBlockReadRepository)
  },
  [GetBlockedPlayersUseCase.INJECTION_KEY]: {
    resolver: asClass(GetBlockedPlayersUseCase)
  }
} as const satisfies DependenciesMap;

export const mutationDependencies = {
  [FriendRequestRepository.INJECTION_KEY]: {
    resolver: asClass(FriendRequestRepository)
  },
  [FriendlyChallengeRepository.INJECTION_KEY]: {
    resolver: asClass(FriendlyChallengeRepository)
  },
  [FriendRequestMapper.INJECTION_KEY]: { resolver: asClass(FriendRequestMapper) },
  [FriendlyChallengeMapper.INJECTION_KEY]: {
    resolver: asClass(FriendlyChallengeMapper)
  },
  [SendFriendRequestUseCase.INJECTION_KEY]: {
    resolver: asClass(SendFriendRequestUseCase)
  },
  [AcceptFriendRequestUseCase.INJECTION_KEY]: {
    resolver: asClass(AcceptFriendRequestUseCase)
  },
  [DeclineFriendRequestUseCase.INJECTION_KEY]: {
    resolver: asClass(DeclineFriendRequestUseCase)
  },
  [MarkFriendRequestAsSeenUseCase.INJECTION_KEY]: {
    resolver: asClass(MarkFriendRequestAsSeenUseCase)
  },
  [SendFriendlyChallengeRequestUseCase.INJECTION_KEY]: {
    resolver: asClass(SendFriendlyChallengeRequestUseCase)
  },
  [CancelFriendlyChallengeRequestUseCase.INJECTION_KEY]: {
    resolver: asClass(CancelFriendlyChallengeRequestUseCase)
  },
  [AcceptFriendlyChallengeUseCase.INJECTION_KEY]: {
    resolver: asClass(AcceptFriendlyChallengeUseCase)
  },
  [DeclineFriendlyChallengeUseCase.INJECTION_KEY]: {
    resolver: asClass(DeclineFriendlyChallengeUseCase)
  },
  [ClearAllPendingChallengesUseCase.INJECTION_KEY]: {
    resolver: asClass(ClearAllPendingChallengesUseCase)
  },
  [FriendMessageRepository.INJECTION_KEY]: {
    resolver: asClass(FriendMessageRepository)
  },
  [PlayerAvailabilityService.INJECTION_KEY]: {
    resolver: asClass(PlayerAvailabilityService)
  },
  [FriendSubscribers.INJECTION_KEY]: {
    resolver: asClass(FriendSubscribers),
    eager: true
  },
  [RemoveFriendUseCase.INJECTION_KEY]: {
    resolver: asClass(RemoveFriendUseCase)
  },
  [AcknowledgeDeclinedChallengeUseCase.INJECTION_KEY]: {
    resolver: asClass(AcknowledgeDeclinedChallengeUseCase)
  },
  [SendFriendMessageUseCase.INJECTION_KEY]: {
    resolver: asClass(SendFriendMessageUseCase)
  },
  [MarkConversationAsReadUseCase.INJECTION_KEY]: {
    resolver: asClass(MarkConversationAsReadUseCase)
  },
  [PlayerBlockRepository.INJECTION_KEY]: {
    resolver: asClass(PlayerBlockRepository)
  },
  [BlockPlayerUseCase.INJECTION_KEY]: {
    resolver: asClass(BlockPlayerUseCase)
  },
  [UnblockPlayerUseCase.INJECTION_KEY]: {
    resolver: asClass(UnblockPlayerUseCase)
  }
} as const satisfies DependenciesMap;
