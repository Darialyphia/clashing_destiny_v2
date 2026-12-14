import { useAuth, useAuthedMutation } from '@/auth/composables/useAuth';
import { useConvexMutation, useConvexQuery } from '@/convex/composables';
import { api } from '@game/api';

const DEFAULT_HEARTBEAT_INTERVAL_MS = 10_000;
// browsers (and Electron) run timers of a page hidden for 5 minutes at most once a minute
const DEFAULT_HIDDEN_HEARTBEAT_INTERVAL_MS = 60_000;

// Only one call runs at a time; calls made meanwhile collapse into one, made with the latest args.
// A dropped call's promise never settles.
const singleFlight = <TArgs, TResult>(
  fn: (args: TArgs) => Promise<TResult>
) => {
  let inFlight = false;
  let next: { args: TArgs; resolve: (result: TResult) => void } | null = null;

  return (args: TArgs): Promise<TResult> => {
    if (inFlight) {
      return new Promise(resolve => {
        next = { args, resolve };
      });
    }
    inFlight = true;
    const first = fn(args);
    void (async () => {
      await first.catch(() => {});
      while (next) {
        const current = next;
        next = null;
        await fn(current.args)
          .then(current.resolve)
          .catch(() => {});
      }
      inFlight = false;
    })();
    return first;
  };
};

export type PresenceOptions = {
  // time between heartbeats while the page is visible
  interval?: number;
  // time between heartbeats while the page is hidden (minimized, background tab)
  hiddenInterval?: number;
};

/**
 * Keeps the current user present in a room while the calling component is alive,
 * including while the page is hidden, at a slower rate.
 * A room is any string: a lobby id, a game id, a page...
 * Pass null as the room (or be logged out) to leave.
 * Returns the token to list the room's users, null until the first heartbeat and for rooms the server keeps private.
 *
 * Vue port of the usePresence hook from @convex-dev/presence/react, which disconnects while the page is hidden instead.
 */
export const usePresenceHeartbeat = (
  roomId: MaybeRefOrGetter<string | null>,
  {
    interval = DEFAULT_HEARTBEAT_INTERVAL_MS,
    hiddenInterval = DEFAULT_HIDDEN_HEARTBEAT_INTERVAL_MS
  }: PresenceOptions = {}
) => {
  const { sessionId: authSessionId } = useAuth();
  const { mutate: heartbeatMutation } = useAuthedMutation(
    api.presence.heartbeat
  );
  const { mutate: disconnect } = useConvexMutation(api.presence.disconnect);
  const heartbeat = singleFlight(heartbeatMutation);

  // one id per composable instance; with the room and the auth session it makes a distinct presence session
  const instanceId = crypto.randomUUID();
  const roomToken = ref<string | null>(null);
  let sessionToken: string | null = null;

  watch(
    () => [toValue(roomId), authSessionId.value] as const,
    ([room, auth], _, onCleanup) => {
      roomToken.value = null;
      sessionToken = null;
      if (!room || !auth) return;

      const presenceSessionId = JSON.stringify([instanceId, room, auth]);
      let canceled = false;
      let timer: ReturnType<typeof setInterval> | undefined;

      // the server disconnects the session when no heartbeat came within 2.5x the interval it last received
      const currentInterval = () =>
        document.hidden ? hiddenInterval : interval;

      const sendHeartbeat = async () => {
        const result = await heartbeat({
          roomId: room,
          presenceSessionId,
          interval: currentInterval()
        });
        // undefined when the mutation failed: convex-vue swallows the error, the next tick retries
        if (!result) return;
        if (canceled) {
          // answered after we left: end the session it opened
          void disconnect({ sessionToken: result.sessionToken });
          return;
        }
        roomToken.value = result.roomToken;
        sessionToken = result.sessionToken;
      };

      const stopHeartbeats = () => {
        if (timer) clearInterval(timer);
        timer = undefined;
      };
      const startHeartbeats = () => {
        stopHeartbeats();
        void sendHeartbeat();
        timer = setInterval(sendHeartbeat, currentInterval());
      };

      // restarting sends a heartbeat right away, so the server learns the new interval before the old deadline
      const onVisibilityChange = () => startHeartbeats();

      // the websocket may already be gone while the page unloads, so this goes over HTTP
      const onBeforeUnload = () => {
        if (!sessionToken) return;
        const body = new Blob(
          [
            JSON.stringify({
              path: 'presence:disconnect',
              args: { sessionToken }
            })
          ],
          { type: 'application/json' }
        );
        navigator.sendBeacon(
          `${import.meta.env.VITE_CONVEX_URL}/api/mutation`,
          body
        );
      };

      startHeartbeats();
      document.addEventListener('visibilitychange', onVisibilityChange);
      window.addEventListener('beforeunload', onBeforeUnload);

      onCleanup(() => {
        canceled = true;
        stopHeartbeats();
        document.removeEventListener('visibilitychange', onVisibilityChange);
        window.removeEventListener('beforeunload', onBeforeUnload);
        if (sessionToken) void disconnect({ sessionToken });
      });
    },
    { immediate: true }
  );

  return { roomToken: readonly(roomToken) };
};

/**
 * Keeps the current user present in a room (see usePresenceHeartbeat) and returns the live list of the room's users.
 * The server only notifies subscribers when someone joins or leaves, not on every heartbeat.
 */
export const usePresence = (
  roomId: MaybeRefOrGetter<string | null>,
  options: PresenceOptions = {}
) => {
  const { roomToken } = usePresenceHeartbeat(roomId, options);

  const { data } = useConvexQuery(
    api.presence.list,
    computed(() => ({ roomToken: roomToken.value ?? '' })),
    { enabled: computed(() => !!roomToken.value) }
  );

  // the query keeps its last result when disabled, so hide it once we left the room
  return computed(() => (roomToken.value ? (data.value ?? []) : []));
};
