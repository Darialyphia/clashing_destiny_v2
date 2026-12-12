import { useEventListener } from '@vueuse/core';
import type { Ref } from 'vue';
import type { Direction } from './overworldMovement';

// key codes are positions on the keyboard: on an AZERTY one, WASD are the ZQSD keys
const KEY_DIRECTIONS: Record<string, Direction> = {
  ArrowUp: 'up',
  ArrowDown: 'down',
  ArrowLeft: 'left',
  ArrowRight: 'right',
  KeyW: 'up',
  KeyS: 'down',
  KeyA: 'left',
  KeyD: 'right'
};
const ACTION_KEYS = ['Space', 'Enter', 'NumpadEnter'];

// modals, popovers (settings, friends) and the onboarding overlay keep the keys for themselves
export const isKeyboardTaken = () =>
  !!document.querySelector('[role="dialog"]');

const getFocusedControl = () =>
  document.activeElement?.closest<HTMLElement>('a, button') ?? null;

/** Listens to the arrows, WASD and the action key, and leaves every other use of the keyboard alone. */
export const useOverworldKeyboard = ({
  heldDirections,
  isPaused,
  ...handlers
}: {
  /** filled with the directions held down, the last one pressed at the end */
  heldDirections: Set<Direction>;
  isPaused: Ref<boolean>;
  onDirection: (direction: Direction) => void;
  onAction: () => void;
  onCancel: () => void;
}) => {
  // two keys can hold the same direction, which only stops when both are released
  const heldKeys = new Set<string>();
  const updateDirections = () => {
    heldDirections.clear();
    for (const key of heldKeys) heldDirections.add(KEY_DIRECTIONS[key]);
  };
  const release = () => {
    heldKeys.clear();
    updateDirections();
  };

  useEventListener(window, 'keydown', e => {
    // this page is still there for a moment while the next one opens
    if (isPaused.value) return;
    if (e.ctrlKey || e.altKey || e.metaKey) return;
    if (isKeyboardTaken()) {
      release();
      return;
    }

    const direction = KEY_DIRECTIONS[e.code];
    if (direction) {
      e.preventDefault();
      if (e.repeat) return;
      // a button clicked earlier would otherwise catch the action key
      getFocusedControl()?.blur();
      heldKeys.add(e.code);
      updateDirections();
      handlers.onDirection(direction);
      return;
    }

    if (ACTION_KEYS.includes(e.code)) {
      if (getFocusedControl()) return;
      e.preventDefault();
      if (!e.repeat) handlers.onAction();
      return;
    }

    if (e.code === 'Escape') handlers.onCancel();
  });

  useEventListener(window, 'keyup', e => {
    if (heldKeys.delete(e.code)) updateDirections();
  });
  // the keyup is never received when the window loses the focus
  useEventListener(window, 'blur', release);
  watch(isPaused, release);
  onScopeDispose(release);
};
