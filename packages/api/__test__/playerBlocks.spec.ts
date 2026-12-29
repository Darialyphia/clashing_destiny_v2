import { describe, expect, it } from 'vitest';
import type { AuthSession } from '../src/convex/auth/entities/session.entity';
import {
  FriendRequest,
  type FriendRequestDoc,
  type FriendRequestId
} from '../src/convex/friend/entities/friendRequest.entity';
import type { FriendRequestMapper } from '../src/convex/friend/mappers/friendRequest.mapper';
import type { FriendlyChallengeRepository } from '../src/convex/friend/repositories/friendlyChallenge.repository';
import type {
  FriendRequestReadRepository,
  FriendRequestRepository
} from '../src/convex/friend/repositories/friendRequest.repository';
import type {
  PlayerBlockReadRepository,
  PlayerBlockRepository
} from '../src/convex/friend/repositories/playerBlock.repository';
import { AcceptFriendRequestUseCase } from '../src/convex/friend/usecases/acceptFriendRequest.usecase';
import { BlockPlayerUseCase } from '../src/convex/friend/usecases/blockPlayer.usecase';
import { GetBlockedPlayersUseCase } from '../src/convex/friend/usecases/getBlockedPlayers.usecase';
import { GetPendingRequestsUseCase } from '../src/convex/friend/usecases/getPendingRequests.usecase';
import { SendFriendRequestUseCase } from '../src/convex/friend/usecases/sendFriendRequest.usecase';
import { UnblockPlayerUseCase } from '../src/convex/friend/usecases/unblockPlayer.usecase';
import type { UserId } from '../src/convex/users/entities/user.entity';
import type {
  UserReadRepository,
  UserRepository
} from '../src/convex/users/repositories/user.repository';

const alice = 'alice' as UserId;
const bobby = 'bobby' as UserId;

type Status = FriendRequestDoc['status'];

const setup = () => {
  let requests: FriendRequestDoc[] = [];
  let blocks: Array<{ blockerId: UserId; blockedId: UserId }> = [];
  let challenges: Array<{ id: string; players: UserId[] }> = [];
  const deletedUsers = new Set<UserId>();
  let nextId = 0;

  const findRequest = (senderId: UserId, receiverId: UserId) =>
    requests.find(r => r.senderId === senderId && r.receiverId === receiverId);
  const addRequest = (senderId: UserId, receiverId: UserId, status: Status) => {
    const _id = `request${nextId++}` as FriendRequestId;
    requests.push({ _id, _creationTime: 0, senderId, receiverId, status, seen: false });
    return _id;
  };

  const friendRequestRepo = {
    getById: async (id: FriendRequestId) => {
      const doc = requests.find(r => r._id === id);
      return doc ? FriendRequest.from(doc) : null;
    },
    getBySenderAndReceiver: async (senderId: UserId, receiverId: UserId) => {
      const doc = findRequest(senderId, receiverId);
      return doc ? FriendRequest.from(doc) : null;
    },
    create: async (input: { senderId: UserId; receiverId: UserId; status: Status }) =>
      addRequest(input.senderId, input.receiverId, input.status),
    // entities change their document in place
    save: async () => {},
    delete: async (id: FriendRequestId) => {
      requests = requests.filter(r => r._id !== id);
    }
  } as unknown as FriendRequestRepository;
  const friendRequestReadRepo = {
    getPendingByReceiverId: async (id: UserId) =>
      requests.filter(r => r.receiverId === id && r.status === 'pending')
  } as unknown as FriendRequestReadRepository;

  const playerBlockRepo = {
    hasBlocked: async (blockerId: UserId, blockedId: UserId) =>
      blocks.some(b => b.blockerId === blockerId && b.blockedId === blockedId),
    create: async (block: (typeof blocks)[number]) => {
      blocks.push(block);
    },
    delete: async (blockerId: UserId, blockedId: UserId) => {
      blocks = blocks.filter(
        b => !(b.blockerId === blockerId && b.blockedId === blockedId)
      );
    }
  } as unknown as PlayerBlockRepository;
  const playerBlockReadRepo = {
    getByBlockerId: async (id: UserId) => blocks.filter(b => b.blockerId === id)
  } as unknown as PlayerBlockReadRepository;

  const friendlyChallengeRepo = {
    getPendingBetweenUsersInEitherDirection: async (a: UserId, b: UserId) =>
      challenges.filter(c => c.players.includes(a) && c.players.includes(b)),
    delete: async (id: string) => {
      challenges = challenges.filter(c => c.id !== id);
    }
  } as unknown as FriendlyChallengeRepository;

  const userRepo = {
    getById: async (id: UserId) => ({ id, isDeleted: deletedUsers.has(id) }),
    getByUsername: async ({ value }: { value: string }) => ({ id: value })
  } as unknown as UserRepository;
  const userReadRepo = {
    getById: async (id: UserId) => ({
      _id: id,
      username: id,
      slug: id,
      deletedAt: deletedUsers.has(id) ? 1 : undefined
    })
  } as unknown as UserReadRepository;

  const as = (userId: UserId) => {
    const ctx = {
      session: { userId } as AuthSession,
      friendRequestMapper: {} as FriendRequestMapper,
      friendRequestRepo,
      friendRequestReadRepo,
      friendlyChallengeRepo,
      playerBlockRepo,
      playerBlockReadRepo,
      userRepo,
      userReadRepo
    };
    return {
      block: (id: UserId) => new BlockPlayerUseCase(ctx).execute({ userId: id }),
      unblock: (id: UserId) => new UnblockPlayerUseCase(ctx).execute({ userId: id }),
      blocked: async () =>
        (await new GetBlockedPlayersUseCase(ctx).execute()).map(({ id }) => id),
      requestFriend: (id: UserId) =>
        new SendFriendRequestUseCase(ctx).execute({ receiverUsername: id }),
      accept: (id: FriendRequestId) =>
        new AcceptFriendRequestUseCase(ctx).execute({ friendRequestId: id }),
      requestsFrom: async () =>
        (await new GetPendingRequestsUseCase(ctx).execute()).map(
          ({ sender }) => sender.id
        )
    };
  };

  return {
    as,
    addRequest,
    deletedUsers,
    statusOf: (from: UserId, to: UserId) => findRequest(from, to)?.status,
    addChallenge: (from: UserId, to: UserId) =>
      challenges.push({ id: `challenge${nextId++}`, players: [from, to] }),
    challengesCount: () => challenges.length
  };
};

describe('blocking a player', () => {
  it.each([
    ['the blocker', alice, bobby],
    ['the blocked player', bobby, alice]
  ])('ends a friendship %s had asked for', async (_, sender, receiver) => {
    const { as, addRequest, addChallenge, statusOf, challengesCount } = setup();
    addRequest(sender, receiver, 'accepted');
    addChallenge(bobby, alice);

    await as(alice).block(bobby);

    expect(statusOf(sender, receiver)).toBeUndefined();
    expect(challengesCount()).toBe(0);
    expect(await as(alice).blocked()).toEqual([bobby]);
    expect(await as(bobby).blocked()).toEqual([]);
  });

  it("answers the blocked player's friend requests as if they weren't blocked", async () => {
    const blocked = setup();
    await blocked.as(alice).block(bobby);
    const normal = setup();

    const send = (world: ReturnType<typeof setup>) =>
      world
        .as(bobby)
        .requestFriend(alice)
        .catch((error: Error) => error.message);

    expect(await send(blocked)).toEqual({ success: true });
    expect(await send(normal)).toEqual({ success: true });
    // sending it again fails the same way
    expect(await send(blocked)).toEqual(await send(normal));

    expect(await blocked.as(alice).requestsFrom()).toEqual([]);
    expect(await normal.as(alice).requestsFrom()).toEqual([bobby]);
  });

  it('hides a request that was already waiting, which can no longer be accepted', async () => {
    const { as, addRequest, statusOf } = setup();
    const request = addRequest(bobby, alice, 'pending');

    await as(alice).block(bobby);

    expect(await as(alice).requestsFrom()).toEqual([]);
    await expect(as(alice).accept(request)).rejects.toThrow('You have blocked');
    expect(statusOf(bobby, alice)).toBe('pending');
  });

  it("takes back the blocker's own request, so it can't be accepted", async () => {
    const { as, addRequest } = setup();
    const request = addRequest(alice, bobby, 'pending');

    await as(alice).block(bobby);

    expect(await as(bobby).requestsFrom()).toEqual([]);
    await expect(as(bobby).accept(request)).rejects.toThrow('not found');
  });

  it("doesn't let the blocker send a request to a player they blocked", async () => {
    const { as } = setup();
    await as(alice).block(bobby);
    await expect(as(alice).requestFriend(bobby)).rejects.toThrow('You have blocked');
  });

  it('is only listed once when done twice', async () => {
    const { as } = setup();
    await as(alice).block(bobby);
    await as(alice).block(bobby);
    expect(await as(alice).blocked()).toEqual([bobby]);
  });

  it('refuses oneself and deleted players, and stops listing players who left', async () => {
    const { as, deletedUsers } = setup();
    await expect(as(alice).block(alice)).rejects.toThrow("can't block yourself");

    await as(alice).block(bobby);
    deletedUsers.add(bobby);
    expect(await as(alice).blocked()).toEqual([]);
    await expect(as(alice).block(bobby)).rejects.toThrow('Player not found');
  });
});

describe('unblocking a player', () => {
  it('forgets the request they sent meanwhile, and lets them send a new one', async () => {
    const { as } = setup();
    await as(alice).block(bobby);
    await as(bobby).requestFriend(alice);

    await as(alice).unblock(bobby);
    expect(await as(alice).blocked()).toEqual([]);
    expect(await as(alice).requestsFrom()).toEqual([]);

    await as(bobby).requestFriend(alice);
    expect(await as(alice).requestsFrom()).toEqual([bobby]);
  });

  it("leaves the requests of players who aren't blocked alone", async () => {
    const { as, addRequest } = setup();
    addRequest(bobby, alice, 'pending');
    await as(alice).unblock(bobby);
    expect(await as(alice).requestsFrom()).toEqual([bobby]);
  });
});
