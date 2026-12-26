import { PLAYER } from './prototypeData';
import { findPlayer, type Player } from './prototypePlayers';

// The friends of the made-up player, and what they do on their own. Who can do what follows the rules of the
// game: only friends are challenged, never during a game, and an accepted challenge opens a private lobby.

export type FriendStatus = 'online' | 'lobby' | 'game' | 'offline';
export type Message = { id: number; text: string; isMine: boolean };
export type Friend = Pick<Player, 'name' | 'avatar'> & {
  status: FriendStatus;
  /** who they play against, when the game can be watched */
  opponent?: string;
  messages: Message[];
  unread: number;
  challenge: 'sent' | 'received' | null;
};
export type Relation = 'me' | 'friend' | 'requested' | 'requesting' | 'none';

export const STATUS_LABELS: Record<FriendStatus, string> = {
  online: 'Online',
  lobby: 'In a lobby',
  game: 'In a game',
  offline: 'Offline'
};
export const BUSY_REASON = 'You are in a lobby, matchmaking or a game';

/** what they answer, one after the other */
const REPLIES: Record<string, string[]> = {
  Mirelle: ['In a game, give me ten minutes!', 'You can watch if you want'],
  Oskar: ['Ha, fair enough', 'Come sit at my table when you’re done'],
  Tamsin: ['Sure! Send me a challenge', 'Ready when you are']
};
const DEFAULT_REPLIES = ['Hey! Thanks for the add', 'Up for a game later?'];

const CHALLENGE_ARRIVES_MS = 20_000;
const CHALLENGE_ANSWER_MS = 3500;
const REQUEST_ANSWER_MS = 4500;
const REPLY_MS = 2200;

type Options = {
  isBusy: Ref<boolean>;
  /** what they say is being read */
  isListOpen: Ref<boolean>;
  notify: (text: string) => void;
  playSound: (id: string) => void;
  /** a challenge was accepted, by them or by the player */
  onDuel: (friend: Friend, isMine: boolean) => void;
};

export const createSocial = ({
  isBusy,
  isListOpen,
  notify,
  playSound,
  onDuel
}: Options) => {
  let nextMessageId = 0;
  const say = (text: string, isMine = false): Message => ({
    id: nextMessageId++,
    text,
    isMine
  });
  const befriend = (
    name: string,
    status: FriendStatus,
    rest: Partial<Friend> = {}
  ): Friend => ({
    name,
    avatar: findPlayer(name)!.avatar,
    status,
    messages: [],
    unread: 0,
    challenge: null,
    ...rest
  });

  const list = ref<Friend[]>([
    befriend('Mirelle', 'game', {
      opponent: 'Corvin',
      messages: [
        say('Good games yesterday!'),
        say('You too. I still can’t beat that Vetruvian deck', true),
        say('Playing it right now, come and watch'),
        say('Then I’ll tell you how to beat it')
      ],
      unread: 2
    }),
    befriend('Oskar', 'lobby', {
      messages: [
        say('Did you open your packs?', true),
        say('All of them. One Legendary, and I already had it')
      ]
    }),
    befriend('Tamsin', 'online'),
    befriend('Bastian', 'offline', {
      messages: [say('Back next week, keep my seat warm')]
    })
  ]);
  // who is there first, then by name
  const friends = computed(() =>
    [...list.value].sort(
      (a, b) =>
        Number(a.status === 'offline') - Number(b.status === 'offline') ||
        a.name.localeCompare(b.name)
    )
  );
  const friendNamed = (name: string) =>
    list.value.find(friend => friend.name === name);
  const isFriend = (name: string) => !!friendNamed(name);

  const timers = new Set<ReturnType<typeof setTimeout>>();
  const later = (ms: number, run: () => void) => {
    const timer = setTimeout(() => {
      timers.delete(timer);
      run();
    }, ms);
    timers.add(timer);
  };
  onScopeDispose(() => timers.forEach(clearTimeout));

  // --- friend requests
  const requests = ref([{ name: 'Corvin', isSeen: false }]);
  const requested = reactive(new Set<string>());
  watch(isListOpen, isOpen => {
    if (isOpen) for (const request of requests.value) request.isSeen = true;
  });

  const relationWith = (name: string): Relation => {
    if (name === PLAYER.name) return 'me';
    if (isFriend(name)) return 'friend';
    if (requested.has(name.toLowerCase())) return 'requested';
    if (requests.value.some(request => request.name === name)) {
      return 'requesting';
    }
    return 'none';
  };
  const answerRequest = (name: string, isAccepted: boolean) => {
    requests.value = requests.value.filter(request => request.name !== name);
    if (isAccepted) list.value.push(befriend(name, 'online'));
  };
  /** returns what is wrong, if anything */
  const addFriend = (typed: string) => {
    const player = findPlayer(typed);
    const name = player?.name ?? typed.trim();
    const relation = relationWith(name);
    if (relation === 'me') {
      return 'You can’t send a friend request to yourself';
    }
    if (relation === 'friend') return `${name} is already your friend`;
    if (relation === 'requested') {
      return 'Friend request already sent to this player';
    }
    if (relation === 'requesting') {
      answerRequest(name, true);
      return null;
    }
    requested.add(name.toLowerCase());
    // like in the game, whether the player exists is not said
    notify('Friend request sent');
    if (player) {
      later(REQUEST_ANSWER_MS, () => {
        requested.delete(name.toLowerCase());
        list.value.push(befriend(name, 'online'));
        notify(`${name} accepted your friend request`);
        playSound('notification');
      });
    }
    return null;
  };
  const removeFriend = (name: string) => {
    list.value = list.value.filter(friend => friend.name !== name);
    if (chatName.value === name) chatName.value = null;
  };

  // --- messages
  const chatName = ref<string | null>(null);
  const chat = computed(() =>
    chatName.value ? friendNamed(chatName.value) : undefined
  );
  watch(
    [chat, isListOpen, () => chat.value?.messages.length],
    () => {
      if (chat.value && isListOpen.value) chat.value.unread = 0;
    },
    { flush: 'sync' }
  );
  const replyCounts: Record<string, number> = {};
  const send = (name: string, text: string) => {
    const friend = friendNamed(name);
    if (!friend || !text.trim()) return;
    friend.messages.push(say(text.trim(), true));
    if (friend.status === 'offline') return;
    const replies = REPLIES[name] ?? DEFAULT_REPLIES;
    const count = replyCounts[name] ?? 0;
    if (count >= replies.length) return;
    replyCounts[name] = count + 1;
    later(REPLY_MS, () => {
      const isRead = chatName.value === name && isListOpen.value;
      if (!isRead) friend.unread++;
      friend.messages.push(say(replies[count]));
      playSound('notification');
    });
  };

  // --- challenges
  const challenge = (name: string) => {
    const friend = friendNamed(name);
    if (!friend || isBusy.value) return;
    friend.challenge = 'sent';
    later(CHALLENGE_ANSWER_MS, () => {
      // taken back in the meantime
      if (friend.challenge !== 'sent') return;
      friend.challenge = null;
      // someone has to say no
      if (friend.status === 'lobby') {
        notify(`${name} declined your challenge`);
        return;
      }
      notify(`${name} accepted your challenge`);
      onDuel(friend, true);
    });
  };
  const cancelChallenge = (name: string) => {
    const friend = friendNamed(name);
    if (friend) friend.challenge = null;
  };
  const acceptChallenge = (name: string) => {
    const friend = friendNamed(name);
    if (!friend || isBusy.value) return;
    friend.challenge = null;
    onDuel(friend, false);
  };
  // no one waits for a player who went to play something else
  watch(isBusy, busy => {
    if (!busy) return;
    for (const friend of list.value) {
      if (friend.challenge === 'sent') friend.challenge = null;
    }
  });
  const received = computed(() =>
    isBusy.value
      ? undefined
      : list.value.find(friend => friend.challenge === 'received')
  );
  const receiveChallenge = () => {
    const friend = friendNamed('Tamsin');
    if (!friend || friend.challenge) return;
    if (isBusy.value) {
      later(CHALLENGE_ARRIVES_MS, receiveChallenge);
      return;
    }
    friend.challenge = 'received';
  };
  later(CHALLENGE_ARRIVES_MS, receiveChallenge);

  const notificationCount = computed(
    () =>
      requests.value.filter(request => !request.isSeen).length +
      list.value.reduce((total, friend) => total + friend.unread, 0)
  );

  return {
    friends,
    friendNamed,
    isFriend,
    relationWith,
    requests,
    answerRequest,
    addFriend,
    removeFriend,
    chatName,
    chat,
    send,
    received,
    challenge,
    cancelChallenge,
    acceptChallenge,
    notificationCount
  };
};
