/**
 * The DOM side of a declared action, attacking or scoring: before it resolves, the minion lifts
 * and aims at its target, so that a secret triggered in between reads as a reaction to it.
 * The beam between them is DeclarationBeam.vue.
 */

/** in ms: long enough to read who acts and on what before anything reacts to it */
export const DECLARE_DURATION = 500;
export const LIFT_Y = -10;
export const LIFT_SCALE = 1.08;
const LIFT_DURATION = 250;

/** as the r, g, b channels, to be used at any opacity */
export const DECLARATION_COLORS = {
  ally: '240, 220, 86',
  enemy: '255, 107, 107'
} as const;

export const getCenter = (el: HTMLElement) => {
  const rect = el.getBoundingClientRect();
  return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
};

export const neutralFilter = (color: string) =>
  `brightness(1) drop-shadow(0 0 0px rgba(${color}, 0))`;
export const glowFilter = (color: string, brightness: number, blur: number) =>
  `brightness(${brightness}) drop-shadow(0 0 ${blur}px rgba(${color}, 1))`;

/** A slight arc from the minion to its target, in `board`'s coordinates like every arrow. */
export const buildBeamPath = (
  minion: HTMLElement,
  target: HTMLElement,
  board: HTMLElement
) => {
  const origin = board.getBoundingClientRect();
  const from = getCenter(minion);
  const to = getCenter(target);
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const bend = 0.15;
  const at = (x: number, y: number) =>
    `${Math.round(x - origin.left)},${Math.round(y - origin.top)}`;
  return `M${at(from.x, from.y)} Q${at(
    (from.x + to.x) / 2 - dy * bend,
    (from.y + to.y) / 2 + dx * bend
  )} ${at(to.x, to.y)}`;
};

/** Lifts the minion, and holds it there until it is settled or dropped. */
export const liftMinion = (minion: HTMLElement, color: string) => {
  // not `transform`: a hit's knockback animates it while the minion is lifted
  const animation = minion.animate(
    [
      { translate: '0px 0px', scale: 1, filter: neutralFilter(color) },
      {
        translate: `0px ${LIFT_Y}px`,
        scale: LIFT_SCALE,
        filter: glowFilter(color, 1.4, 10)
      }
    ],
    {
      duration: LIFT_DURATION,
      easing: 'cubic-bezier(0.2, 0.8, 0.3, 1.2)',
      fill: 'forwards'
    }
  );
  /** back to its place at once */
  const drop = () => animation.cancel();

  return {
    drop,
    /** back to its place, `speed` times faster than it lifted */
    settle: async (speed = 1) => {
      animation.playbackRate = -speed;
      animation.play();
      // rejects when it is dropped meanwhile
      await animation.finished.then(drop).catch(() => {});
    }
  };
};
