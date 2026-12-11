/**
 * The DOM side of a hit on the board: the attacker's lunge, the hit flash,
 * the knockback and the burst of particles. Every function animates with the
 * Web Animations API and resolves once its part is over.
 */

export type Direction = { x: number; y: number };

/**
 * The z-indexes raised on each element, and its own inline z-index before any of them:
 * a card can be raised twice at once (struck, then striking back before its hit is over).
 */
const raises = new Map<HTMLElement, { original: string; levels: number[] }>();

/**
 * Draws `element` above the rest of the board until the returned function is called.
 * A board card is flattened into its slot, and the slot into its zone: lifting the card
 * in 3D does not bring it forward, its z-index and each of its containers' up to `root` do.
 */
export const raiseAbove = (
  element: HTMLElement,
  root: HTMLElement | null | undefined,
  level: number
) => {
  const chain: HTMLElement[] = [];
  for (
    let current: HTMLElement | null = element;
    current && current !== root && current !== document.body;
    current = current.parentElement
  ) {
    chain.push(current);
  }

  chain.forEach(el => {
    const raise = raises.get(el) ?? { original: el.style.zIndex, levels: [] };
    raise.levels.push(level);
    raises.set(el, raise);
    el.style.zIndex = `${Math.max(...raise.levels)}`;
  });

  let isLowered = false;
  return () => {
    if (isLowered) return;
    isLowered = true;
    chain.forEach(el => {
      const raise = raises.get(el);
      if (!raise) return;
      raise.levels.splice(raise.levels.indexOf(level), 1);
      if (raise.levels.length) {
        el.style.zIndex = `${Math.max(...raise.levels)}`;
      } else {
        el.style.zIndex = raise.original;
        raises.delete(el);
      }
    });
  };
};

/** A lunging card draws above everything else on the board; a struck one, right under it. */
export const ATTACKER_LEVEL = 10;
export const STRUCK_LEVEL = 9;

/**
 * From `from` towards `to`, in `to`'s own CSS pixels: the board sits under a camera that
 * scales and tilts it, so the on-screen distance is divided by the element's on-screen scale.
 */
export const getLocalOffset = (from: HTMLElement, to: HTMLElement) => {
  const fromRect = from.getBoundingClientRect();
  const toRect = to.getBoundingClientRect();
  const scaleX = fromRect.width / (from.offsetWidth || 1) || 1;
  const scaleY = fromRect.height / (from.offsetHeight || 1) || 1;
  return {
    x:
      (toRect.left + toRect.width / 2 - (fromRect.left + fromRect.width / 2)) /
      scaleX,
    y:
      (toRect.top + toRect.height / 2 - (fromRect.top + fromRect.height / 2)) /
      scaleY
  };
};

export const normalize = ({ x, y }: Direction): Direction => {
  const length = Math.hypot(x, y);
  return length ? { x: x / length, y: y / length } : { x: 0, y: -1 };
};

const LUNGE_LIFT = 'translateZ(20px)';
// how far the attacker's edge goes past its target's: they barely touch
const LUNGE_OVERLAP = 8;

/** Half the extent of an element along `direction`: from its center to its edge that way. */
const halfExtent = (element: HTMLElement, direction: Direction) =>
  (Math.abs(direction.x) * element.offsetWidth +
    Math.abs(direction.y) * element.offsetHeight) /
  2;

/**
 * The attacker's lunge: it draws back (`windUp`), dashes at the target until their edges
 * touch (`strike`), holds there while it attacks, and snaps back home at once (`snapBack`).
 */
export const createLunge = (
  attacker: HTMLElement,
  target: HTMLElement,
  board: HTMLElement | null | undefined
) => {
  const lower = raiseAbove(attacker, board, ATTACKER_LEVEL);
  const offset = getLocalOffset(attacker, target);
  const direction = normalize(offset);
  const reach = Math.max(
    0,
    Math.hypot(offset.x, offset.y) -
      halfExtent(attacker, direction) -
      halfExtent(target, direction) +
      LUNGE_OVERLAP
  );
  const windUpPosition = `translate(${-direction.x * 10}px, ${-direction.y * 10}px) ${LUNGE_LIFT} scale(1.06)`;
  const contactPosition = `translate(${direction.x * reach}px, ${direction.y * reach}px) ${LUNGE_LIFT}`;
  let current: Animation | undefined;

  const play = (keyframes: Keyframe[], options: KeyframeAnimationOptions) => {
    const previous = current;
    current = attacker.animate(keyframes, { fill: 'forwards', ...options });
    // the new animation starts from where the previous one held
    previous?.cancel();
    return current.finished.catch(() => {});
  };

  return {
    direction,
    windUp: () =>
      play([{ transform: 'none' }, { transform: windUpPosition }], {
        duration: 120,
        easing: 'cubic-bezier(0.2, 0.8, 0.3, 1)'
      }),
    strike: () =>
      play([{ transform: windUpPosition }, { transform: contactPosition }], {
        duration: 70,
        easing: 'cubic-bezier(0.6, 0, 1, 0.6)'
      }),
    /** back home at once: a snap reads snappier than a return trip */
    snapBack: () => {
      current?.cancel();
      current = undefined;
      lower();
    }
  };
};

/** The struck sprite flashes white, then flushes red as it recovers. */
export const flashHit = (sprite: HTMLElement | null) =>
  sprite
    ?.animate(
      [
        { filter: 'brightness(0) invert(1)' },
        { filter: 'brightness(0) invert(1)', offset: 0.15 },
        {
          filter:
            'sepia(100%) hue-rotate(-40deg) brightness(75%) saturate(180%) drop-shadow(0 0 10px red)',
          offset: 0.4
        },
        { filter: 'none' }
      ],
      { duration: 400, easing: 'ease-out' }
    )
    .finished.catch(() => {});

/** The struck card is thrown back along `direction`, tilting with the blow, and settles. */
export const knockBack = (
  element: HTMLElement,
  direction: Direction,
  amount: number
) => {
  const distance = Math.min(16, 7 + amount * 1.5);
  const tilt = (direction.x >= 0 ? 1 : -1) * Math.min(8, 3 + amount);
  const at = (factor: number, rotation: number) =>
    `translate(${direction.x * distance * factor}px, ${direction.y * distance * factor}px) rotate(${rotation}deg)`;
  return element
    .animate(
      [
        { transform: 'none' },
        { transform: at(1, tilt), offset: 0.18 },
        { transform: at(-0.2, -tilt * 0.3), offset: 0.55 },
        { transform: at(0.05, tilt * 0.1), offset: 0.8 },
        { transform: 'none' }
      ],
      { duration: 380, easing: 'ease-out' }
    )
    .finished.catch(() => {});
};

const BLOOD_COLORS = ['#ff3b3b', '#d9161f', '#ff7a6b', '#8f0d16'];
const GRAVITY = 420; // px/s²

/**
 * A burst of red squares out of the struck card, sprayed away from the blow (`direction`),
 * or all around when it came from nowhere on the board. The bigger the hit, the more of them.
 */
export const burstParticles = (
  container: HTMLElement,
  amount: number,
  direction: Direction | null
) => {
  const count = Math.min(30, 10 + amount * 3);
  const baseAngle = direction
    ? Math.atan2(direction.y, direction.x)
    : -Math.PI / 2;
  const spread = direction ? Math.PI * 0.45 : Math.PI;

  for (let i = 0; i < count; i++) {
    const particle = document.createElement('div');
    const size = 4 + Math.floor(Math.random() * 3);
    Object.assign(particle.style, {
      position: 'absolute',
      left: '50%',
      top: '45%',
      width: `${size}px`,
      height: `${size}px`,
      background: BLOOD_COLORS[i % BLOOD_COLORS.length],
      pointerEvents: 'none',
      zIndex: '2'
    });
    container.appendChild(particle);

    const angle = baseAngle + (Math.random() * 2 - 1) * spread;
    const speed = 90 + Math.random() * 130; // px/s
    const duration = 450 + Math.random() * 250; // ms
    const vx = Math.cos(angle) * speed;
    const vy = Math.sin(angle) * speed - 60; // a little lift before it falls
    // sample the arc: gravity bends it down
    const keyframes: Keyframe[] = Array.from({ length: 6 }, (_, step) => {
      const t = ((step / 5) * duration) / 1000;
      const x = vx * t;
      const y = vy * t + (GRAVITY * t * t) / 2;
      return {
        transform: `translateZ(12px) translate(${x}px, ${y}px) scale(${1 - step * 0.12})`,
        opacity: step < 3 ? 1 : 1 - (step - 2) / 3
      };
    });
    particle
      .animate(keyframes, { duration, easing: 'linear' })
      .finished.catch(() => {})
      .finally(() => particle.remove());
  }
};

/** Animates an fx element appended to `container` and removes it once it's done. */
const spawn = (
  container: HTMLElement,
  style: Partial<CSSStyleDeclaration>,
  keyframes: Keyframe[],
  options: KeyframeAnimationOptions
) => {
  const element = document.createElement('div');
  Object.assign(element.style, {
    position: 'absolute',
    pointerEvents: 'none',
    zIndex: '3',
    ...style
  });
  container.appendChild(element);
  return element
    .animate(keyframes, { fill: 'both', ...options })
    .finished.catch(() => {})
    .finally(() => element.remove());
};

// the fx draw above the card's art and its particles
const IMPACT_LIFT = 'translateZ(14px)';

/**
 * Where the blow lands, on the struck card's edge facing its source: a white flash,
 * a shock ring and two crossing slashes, all bigger for a bigger hit.
 * `direction` is the blow's, from its source to the card; without one the blow lands in the middle.
 */
export const impactBurst = (
  container: HTMLElement,
  direction: Direction | null,
  amount: number
) => {
  const power = 1 + Math.min(amount, 10) * 0.1;
  const reach = direction ? halfExtent(container, direction) * 0.55 : 0;
  const left = `calc(50% + ${-(direction?.x ?? 0) * reach}px)`;
  const top = `calc(45% + ${-(direction?.y ?? 0) * reach}px)`;
  const centered = (size: number) => ({
    left,
    top,
    width: `${size}px`,
    height: `${size}px`,
    marginLeft: `${-size / 2}px`,
    marginTop: `${-size / 2}px`
  });

  void spawn(
    container,
    {
      ...centered(110 * power),
      borderRadius: '50%',
      background:
        'radial-gradient(circle, white 0%, rgba(255, 244, 214, 0.9) 22%, rgba(255, 170, 90, 0.45) 45%, transparent 70%)'
    },
    [
      { transform: `${IMPACT_LIFT} scale(0.2)`, opacity: 1 },
      { transform: `${IMPACT_LIFT} scale(1)`, opacity: 1, offset: 0.3 },
      { transform: `${IMPACT_LIFT} scale(1.3)`, opacity: 0 }
    ],
    { duration: 260, easing: 'cubic-bezier(0.2, 0.8, 0.3, 1)' }
  );

  void spawn(
    container,
    {
      ...centered(60 * power),
      borderRadius: '50%',
      border: 'solid 4px rgba(255, 236, 200, 0.95)',
      boxShadow:
        '0 0 10px rgba(255, 190, 110, 0.9), inset 0 0 8px rgba(255, 190, 110, 0.7)'
    },
    [
      { transform: `${IMPACT_LIFT} scale(0.3)`, opacity: 1 },
      { transform: `${IMPACT_LIFT} scale(${1.6 + power * 0.4})`, opacity: 0 }
    ],
    { duration: 380, easing: 'cubic-bezier(0.1, 0.7, 0.3, 1)' }
  );

  // two slashes crossing across the blow
  const blowAngle = direction
    ? (Math.atan2(direction.y, direction.x) * 180) / Math.PI
    : -90;
  [blowAngle + 90 + 30, blowAngle + 90 - 30].forEach((angle, index) => {
    const length = 70 * power;
    void spawn(
      container,
      {
        left,
        top,
        width: `${length}px`,
        height: '4px',
        marginLeft: `${-length / 2}px`,
        marginTop: '-2px',
        borderRadius: '2px',
        background:
          'linear-gradient(90deg, transparent, white 30%, white 70%, transparent)',
        boxShadow: '0 0 8px 2px rgba(255, 200, 120, 0.9)'
      },
      [
        {
          transform: `${IMPACT_LIFT} rotate(${angle}deg) scaleX(0)`,
          opacity: 1
        },
        {
          transform: `${IMPACT_LIFT} rotate(${angle}deg) scaleX(1) scaleY(1.2)`,
          opacity: 1,
          offset: 0.35
        },
        {
          transform: `${IMPACT_LIFT} rotate(${angle}deg) scaleX(1.15) scaleY(0)`,
          opacity: 0
        }
      ],
      { duration: 240, delay: index * 30, easing: 'ease-out' }
    );
  });
};
