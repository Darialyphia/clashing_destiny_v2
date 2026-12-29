import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AuthSession } from '../src/convex/auth/entities/session.entity';
import {
  COSMETIC_KINDS,
  type OwnedCosmetic
} from '../src/convex/cosmetic/cosmetic.constants';
import { canUseEmote, EMOTE_IDS, EMOTES } from '../src/convex/cosmetic/emotes';
import type { OwnedCosmeticRepository } from '../src/convex/cosmetic/repositories/ownedCosmetic.repository';
import { FRIEND_MESSAGE_RATE_LIMIT } from '../src/convex/friend/conversation';
import type { FriendMessageRepository } from '../src/convex/friend/repositories/friendMessage.repository';
import type { FriendRequestRepository } from '../src/convex/friend/repositories/friendRequest.repository';
import { SendFriendMessageUseCase } from '../src/convex/friend/usecases/sendFriendMessage.usecase';
import { shopCatalog } from '../src/convex/shop/catalog';
import type { UserId } from '../src/convex/users/entities/user.entity';

const alice = 'alice' as UserId;
const bobby = 'bobby' as UserId;
const { count, windowMs } = FRIEND_MESSAGE_RATE_LIMIT;

afterEach(() => {
  vi.useRealTimers();
});

describe('using an emote', () => {
  /** There is no paid emote yet: one of them is, while this runs. */
  const sell = (run: () => void) => {
    const derp: { isFree: boolean } = EMOTES.derp;
    derp.isFree = false;
    try {
      run();
    } finally {
      derp.isFree = true;
    }
  };

  it('lets everybody use the free ones, and nobody the unknown ones', () => {
    expect(canUseEmote('lul', [])).toBe(true);
    expect(canUseEmote('nope', [])).toBe(false);
    expect(canUseEmote('toString', [])).toBe(false);
    expect(canUseEmote({ id: 'lul' }, [])).toBe(false);
  });

  it('keeps the paid ones for the players who own them', () => {
    sell(() => {
      expect(canUseEmote('derp', [])).toBe(false);
      expect(
        canUseEmote('derp', [{ kind: COSMETIC_KINDS.CARD_SKIN, itemId: 'derp' }])
      ).toBe(false);
      expect(canUseEmote('derp', [{ kind: COSMETIC_KINDS.EMOTE, itemId: 'derp' }])).toBe(
        true
      );
    });
  });

  it('sells every paid one, and no free one', () => {
    const soldIds = shopCatalog
      .flatMap(offer => offer.contents)
      .flatMap(item =>
        item.type === 'cosmetic' && item.kind === COSMETIC_KINDS.EMOTE
          ? [item.itemId]
          : []
      );
    expect(soldIds).toEqual(EMOTE_IDS.filter(id => !EMOTES[id].isFree));
  });
});

describe('sending an emote to a friend', () => {
  const setup = ({
    areFriends = true,
    owned = []
  }: { areFriends?: boolean; owned?: OwnedCosmetic[] } = {}) => {
    const messages: Array<Record<string, unknown> & { _creationTime: number }> = [];
    const useCase = new SendFriendMessageUseCase({
      session: { userId: alice } as AuthSession,
      ownedCosmeticRepo: {
        getByOwnerId: async () => owned
      } as unknown as OwnedCosmeticRepository,
      friendRequestRepo: {
        areFriends: async () => areFriends
      } as unknown as FriendRequestRepository,
      friendMessageRepo: {
        getSentSince: async (_author: UserId, _recipient: UserId, since: number) =>
          messages.filter(message => message._creationTime > since),
        create: async (message: Record<string, unknown>) => {
          messages.push({ ...message, _creationTime: Date.now() });
        }
      } as unknown as FriendMessageRepository
    });
    return { messages, useCase };
  };

  it('sends it as a message of its own', async () => {
    const { messages, useCase } = setup();

    await useCase.execute({ friendId: bobby, emoteId: 'lul' });

    expect(messages).toEqual([
      expect.objectContaining({
        authorId: alice,
        recipientId: bobby,
        text: '',
        emoteId: 'lul'
      })
    ]);
  });

  it('refuses an unknown emote, and one for someone who is not a friend', async () => {
    const { messages, useCase } = setup();
    const { useCase: toStranger } = setup({ areFriends: false });

    await expect(useCase.execute({ friendId: bobby, emoteId: 'nope' })).rejects.toThrow(
      'You do not have this emote'
    );
    await expect(toStranger.execute({ friendId: bobby, emoteId: 'lul' })).rejects.toThrow(
      'only send messages to your friends'
    );
    expect(messages).toEqual([]);
  });

  it('still sends texts, but no empty one', async () => {
    const { messages, useCase } = setup();

    await useCase.execute({ friendId: bobby, text: ' hi ' });

    expect(messages).toEqual([expect.objectContaining({ text: 'hi' })]);
    await expect(useCase.execute({ friendId: bobby, text: ' ' })).rejects.toThrow(
      'empty'
    );
  });

  it('limits how fast messages and emotes are sent', async () => {
    vi.useFakeTimers();
    const { messages, useCase } = setup();
    for (let i = 0; i < count; i++) {
      await useCase.execute({ friendId: bobby, emoteId: 'lul' });
    }

    await expect(useCase.execute({ friendId: bobby, text: 'hi' })).rejects.toThrow(
      'too fast'
    );

    vi.advanceTimersByTime(windowMs + 1);
    await useCase.execute({ friendId: bobby, text: 'hi' });
    expect(messages).toHaveLength(count + 1);
  });
});
