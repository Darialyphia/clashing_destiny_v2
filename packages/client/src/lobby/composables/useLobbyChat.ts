import { useAuthedMutation, useAuthedQuery } from '@/auth/composables/useAuth';
import { useMe } from '@/auth/composables/useMe';
import { useToast } from '@/ui/composables/useToast';
import { getErrorMessage } from '@/utils/formatters';
import { api, type LobbyId } from '@game/api';
import { useEventListener, useResizeObserver } from '@vueuse/core';

/** how far from the newest message still counts as reading it */
const NEAR_BOTTOM = 40;

/** What is said in a lobby and what the player is writing. `list` is the element the messages scroll in. */
export const useLobbyChat = (
  lobbyId: MaybeRefOrGetter<LobbyId>,
  list: Readonly<Ref<HTMLElement | null>>
) => {
  const { data: me } = useMe();
  const { add: addToast } = useToast();
  const { data, error } = useAuthedQuery(
    api.lobbies.messages,
    computed(() => ({ lobbyId: toValue(lobbyId) }))
  );

  const messages = computed(() =>
    data.value?.map((message, index, all) => ({
      ...message,
      isMine: message.authorId === me.value?.id,
      /** the name is only shown on the first of several messages in a row */
      isFirst: all[index - 1]?.authorId !== message.authorId
    }))
  );

  // the newest message stays in sight, except while reading older ones
  let isAtBottom = true;
  useEventListener(list, 'scroll', () => {
    const { scrollHeight, scrollTop, clientHeight } = list.value!;
    isAtBottom = scrollHeight - scrollTop - clientHeight <= NEAR_BOTTOM;
  });
  const showNewest = () =>
    list.value?.scrollTo({ top: list.value.scrollHeight });
  watch(
    () => messages.value?.at(-1),
    async (newest, previous) => {
      if (newest?.id === previous?.id) return;
      if (!isAtBottom && !newest?.isMine) return;
      await nextTick();
      showNewest();
    }
  );
  // it has less room when the text field grows
  useResizeObserver(list, () => {
    if (isAtBottom) showNewest();
  });

  const text = ref('');
  const { mutate } = useAuthedMutation(api.lobbies.sendMessage, {
    onError(error: Error) {
      addToast({
        title: 'Could not send message',
        description: getErrorMessage(error),
        variant: 'error'
      });
    }
  });
  const send = async () => {
    const message = text.value;
    if (!message.trim()) return;
    text.value = '';
    const result = await mutate({ lobbyId: toValue(lobbyId), text: message });
    // given back, unless another one is already being written
    if (!result) text.value ||= message;
  };

  return { messages, error, text, send };
};
