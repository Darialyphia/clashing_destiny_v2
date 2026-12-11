import type { ReplayPlayer } from '@game/engine/src/client/replay-player';

/**
 * The playback state of a replay player, as reactive values.
 */
export const useReplayPlayer = (player: ReplayPlayer) => {
  // the player is a plain class: this counter makes the computed values follow its changes
  const version = ref(0);
  const stop = player.onChange(() => {
    version.value++;
  });
  onScopeDispose(() => {
    stop();
    // stops sending snapshots to a client that is going away
    player.pause();
  });

  const track = <T>(read: () => T) =>
    computed(() => {
      void version.value;
      return read();
    });

  return {
    cursor: track(() => player.cursor),
    snapshotCount: track(() => player.snapshotCount),
    isPlaying: track(() => player.isPlaying),
    isAtStart: track(() => player.isAtStart),
    isAtEnd: track(() => player.isAtEnd)
  };
};
