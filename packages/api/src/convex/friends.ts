import { v } from 'convex/values';
import { paginationOptsValidator } from 'convex/server';
import { RemoveFriendUseCase } from './friend/usecases/removeFriend.usecase';
import { BlockPlayerUseCase } from './friend/usecases/blockPlayer.usecase';
import { UnblockPlayerUseCase } from './friend/usecases/unblockPlayer.usecase';
import { GetBlockedPlayersUseCase } from './friend/usecases/getBlockedPlayers.usecase';
import { AcknowledgeDeclinedChallengeUseCase } from './friend/usecases/acknowledgeDeclinedChallenge.usecase';
import { GetFriendlyChallengesUseCase } from './friend/usecases/getFriendlyChallenges.usecase';
import { SendFriendMessageUseCase } from './friend/usecases/sendFriendMessage.usecase';
import { GetConversationUseCase } from './friend/usecases/getConversation.usecase';
import { MarkConversationAsReadUseCase } from './friend/usecases/markConversationAsRead.usecase';
import { GetFriendsUseCase } from './friend/usecases/getFriends.usecase';
import { GetPendingRequestsUseCase } from './friend/usecases/getPendingRequests.usecase';
import { MarkFriendRequestAsSeenUseCase } from './friend/usecases/markFriendRequestAsSeen.usecase';
import {
  internalMutationWithContainer,
  mutationWithContainer,
  queryWithContainer
} from './shared/container';
import { SendFriendRequestUseCase } from './friend/usecases/sendFriendRequest.usecase';
import { AcceptFriendRequestUseCase } from './friend/usecases/acceptFriendRequest.usecase';
import { DeclineFriendRequestUseCase } from './friend/usecases/declineFriendRequest.usecase';
import { SendFriendlyChallengeRequestUseCase } from './friend/usecases/sendFriendlyChallengeRequest.usecase';
import { CancelFriendlyChallengeRequestUseCase } from './friend/usecases/cancelFriendlyChallengeRequest.usecase';
import { AcceptFriendlyChallengeUseCase } from './friend/usecases/acceptFriendlyChallenge.usecase';
import { DeclineFriendlyChallengeUseCase } from './friend/usecases/declineFriendlyChallenge.usecase';
import { ClearAllPendingChallengesUseCase } from './friend/usecases/clearAllPendingChallenges.usecase';

export const list = queryWithContainer({
  args: {},
  handler: async ctx => {
    const usecase = ctx.resolve<GetFriendsUseCase>(GetFriendsUseCase.INJECTION_KEY);

    return usecase.execute();
  }
});

export const pendingRequests = queryWithContainer({
  args: {},
  handler: async ctx => {
    const usecase = ctx.resolve<GetPendingRequestsUseCase>(
      GetPendingRequestsUseCase.INJECTION_KEY
    );

    return usecase.execute();
  }
});

export const markFriendRequestsAsSeen = mutationWithContainer({
  args: {},
  handler: async ctx => {
    const usecase = ctx.resolve<MarkFriendRequestAsSeenUseCase>(
      MarkFriendRequestAsSeenUseCase.INJECTION_KEY
    );

    return usecase.execute();
  }
});

export const sendFriendRequest = mutationWithContainer({
  args: {
    receiverUsername: v.string()
  },
  handler: async (ctx, args) => {
    const usecase = ctx.resolve<SendFriendRequestUseCase>(
      SendFriendRequestUseCase.INJECTION_KEY
    );

    return usecase.execute({ receiverUsername: args.receiverUsername });
  }
});

export const acceptFriendRequest = mutationWithContainer({
  args: {
    friendRequestId: v.id('friendRequests')
  },
  handler: async (ctx, args) => {
    const usecase = ctx.resolve<AcceptFriendRequestUseCase>(
      AcceptFriendRequestUseCase.INJECTION_KEY
    );

    return usecase.execute({ friendRequestId: args.friendRequestId });
  }
});

export const declineFriendRequest = mutationWithContainer({
  args: {
    friendRequestId: v.id('friendRequests')
  },
  handler: async (ctx, args) => {
    const usecase = ctx.resolve<DeclineFriendRequestUseCase>(
      DeclineFriendRequestUseCase.INJECTION_KEY
    );

    return usecase.execute({ friendRequestId: args.friendRequestId });
  }
});

export const sendChallengeRequest = mutationWithContainer({
  args: {
    challengedUserId: v.id('users')
  },
  handler: async (ctx, args) => {
    const useCase = ctx.resolve<SendFriendlyChallengeRequestUseCase>(
      SendFriendlyChallengeRequestUseCase.INJECTION_KEY
    );
    return await useCase.execute(args);
  }
});

export const cancelChallengeRequest = mutationWithContainer({
  args: {
    challengeId: v.id('friendlyChallenges')
  },
  handler: async (ctx, args) => {
    const useCase = ctx.resolve<CancelFriendlyChallengeRequestUseCase>(
      CancelFriendlyChallengeRequestUseCase.INJECTION_KEY
    );
    return await useCase.execute({
      challengeId: args.challengeId
    });
  }
});

export const acceptChallengeRequest = mutationWithContainer({
  args: {
    challengeId: v.id('friendlyChallenges')
  },
  handler: async (ctx, args) => {
    const useCase = ctx.resolve<AcceptFriendlyChallengeUseCase>(
      AcceptFriendlyChallengeUseCase.INJECTION_KEY
    );
    return await useCase.execute({
      challengeId: args.challengeId
    });
  }
});

export const declineChallengeRequest = mutationWithContainer({
  args: {
    challengeId: v.id('friendlyChallenges')
  },
  handler: async (ctx, args) => {
    const useCase = ctx.resolve<DeclineFriendlyChallengeUseCase>(
      DeclineFriendlyChallengeUseCase.INJECTION_KEY
    );
    return await useCase.execute({
      challengeId: args.challengeId
    });
  }
});

export const clearAllPendingChallenges = internalMutationWithContainer({
  args: {
    userIds: v.array(v.id('users'))
  },
  handler: async (ctx, input) => {
    const usecase = ctx.resolve<ClearAllPendingChallengesUseCase>(
      ClearAllPendingChallengesUseCase.INJECTION_KEY
    );

    return usecase.execute({
      userIds: input.userIds
    });
  }
});

export const removeFriend = mutationWithContainer({
  args: {
    friendId: v.id('users')
  },
  handler: async (ctx, args) => {
    const usecase = ctx.resolve<RemoveFriendUseCase>(RemoveFriendUseCase.INJECTION_KEY);

    return usecase.execute({ friendId: args.friendId });
  }
});

export const blockedPlayers = queryWithContainer({
  args: {},
  handler: async ctx => {
    const usecase = ctx.resolve<GetBlockedPlayersUseCase>(
      GetBlockedPlayersUseCase.INJECTION_KEY
    );

    return usecase.execute();
  }
});

export const blockPlayer = mutationWithContainer({
  args: {
    userId: v.id('users')
  },
  handler: async (ctx, args) => {
    const usecase = ctx.resolve<BlockPlayerUseCase>(BlockPlayerUseCase.INJECTION_KEY);

    return usecase.execute({ userId: args.userId });
  }
});

export const unblockPlayer = mutationWithContainer({
  args: {
    userId: v.id('users')
  },
  handler: async (ctx, args) => {
    const usecase = ctx.resolve<UnblockPlayerUseCase>(UnblockPlayerUseCase.INJECTION_KEY);

    return usecase.execute({ userId: args.userId });
  }
});

export const challenges = queryWithContainer({
  args: {},
  handler: async ctx => {
    const usecase = ctx.resolve<GetFriendlyChallengesUseCase>(
      GetFriendlyChallengesUseCase.INJECTION_KEY
    );

    return usecase.execute();
  }
});

export const acknowledgeDeclinedChallenge = mutationWithContainer({
  args: {
    challengeId: v.id('friendlyChallenges')
  },
  handler: async (ctx, args) => {
    const usecase = ctx.resolve<AcknowledgeDeclinedChallengeUseCase>(
      AcknowledgeDeclinedChallengeUseCase.INJECTION_KEY
    );

    return usecase.execute({ challengeId: args.challengeId });
  }
});

export const conversation = queryWithContainer({
  args: {
    friendId: v.id('users'),
    paginationOpts: paginationOptsValidator
  },
  handler: async (ctx, args) => {
    const usecase = ctx.resolve<GetConversationUseCase>(
      GetConversationUseCase.INJECTION_KEY
    );

    return usecase.execute({
      friendId: args.friendId,
      paginationOpts: args.paginationOpts
    });
  }
});

export const sendMessage = mutationWithContainer({
  args: {
    friendId: v.id('users'),
    text: v.string()
  },
  handler: async (ctx, args) => {
    const usecase = ctx.resolve<SendFriendMessageUseCase>(
      SendFriendMessageUseCase.INJECTION_KEY
    );

    return usecase.execute({ friendId: args.friendId, text: args.text });
  }
});

export const sendEmote = mutationWithContainer({
  args: {
    friendId: v.id('users'),
    emoteId: v.string()
  },
  handler: async (ctx, args) => {
    const usecase = ctx.resolve<SendFriendMessageUseCase>(
      SendFriendMessageUseCase.INJECTION_KEY
    );

    return usecase.execute({ friendId: args.friendId, emoteId: args.emoteId });
  }
});

export const markConversationAsRead = mutationWithContainer({
  args: {
    friendId: v.id('users')
  },
  handler: async (ctx, args) => {
    const usecase = ctx.resolve<MarkConversationAsReadUseCase>(
      MarkConversationAsReadUseCase.INJECTION_KEY
    );

    return usecase.execute({ friendId: args.friendId });
  }
});
