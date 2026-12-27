// not in TypeScript's DOM types, and missing for real on iOS and iPadOS
type LockableOrientation = ScreenOrientation & {
  lock?: (orientation: 'landscape') => Promise<void>;
};

const orientation = window.screen.orientation as
  | LockableOrientation
  | undefined;

const lockLandscape = async () => {
  if (!orientation?.lock) return false;
  try {
    await orientation.lock('landscape');
    return true;
  } catch {
    // desktop, or a browser tab that is not fullscreen
    return false;
  }
};

/**
 * Keeps the game in landscape wherever the device allows it: in the installed app from the start,
 * in a browser tab for as long as it is fullscreen.
 */
export const keepLandscape = () => {
  void lockLandscape();
  document.addEventListener('fullscreenchange', () => {
    if (document.fullscreenElement) void lockLandscape();
  });
};

/** Whether a browser tab may be turned to landscape by going fullscreen. */
export const canForceLandscape = () =>
  !!orientation?.lock && document.fullscreenEnabled;

/** Browsers only allow it from a tap. Resolves to false when the device refused. */
export const forceLandscape = async () => {
  try {
    await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
  } catch {
    return false;
  }
  const isLocked = await lockLandscape();
  if (!isLocked && document.fullscreenElement) await document.exitFullscreen();
  return isLocked;
};
