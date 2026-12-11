/**
 * The DOM side of a death on the board: embers and smoke rise from the burning card.
 * They are drawn on the game's fx layer, over the screen, since the card leaves the board while they rise.
 */

export const GAME_FX_LAYER_ID = 'game-fx-layer';

const EMBER_COLORS = ['#fff1b8', '#ffd36b', '#ff9a3c', '#ff5a1f'];
const EMBER_COUNT = 34;
const SMOKE_COUNT = 7;

const random = (min: number, max: number) => min + Math.random() * (max - min);

const spawnParticle = (
  layer: HTMLElement,
  style: Partial<CSSStyleDeclaration>,
  keyframes: Keyframe[],
  options: KeyframeAnimationOptions
) => {
  const particle = document.createElement('div');
  Object.assign(particle.style, {
    position: 'absolute',
    top: '0',
    left: '0',
    pointerEvents: 'none',
    ...style
  });
  layer.appendChild(particle);
  particle
    .animate(keyframes, { fill: 'both', ...options })
    .finished.catch(() => {})
    .finally(() => particle.remove());
};

/** Embers fly up out of `element` while it burns, over a puff of smoke. */
export const emberBurst = (element: HTMLElement) => {
  const layer = document.getElementById(GAME_FX_LAYER_ID);
  if (!layer) return;
  const rect = element.getBoundingClientRect();
  if (!rect.width || !rect.height) return;

  for (let i = 0; i < SMOKE_COUNT; i++) {
    const size = random(26, 44);
    const x = rect.left + random(0.15, 0.85) * rect.width - size / 2;
    const y = rect.top + random(0.35, 0.8) * rect.height - size / 2;
    const rise = random(30, 60);
    spawnParticle(
      layer,
      {
        width: `${size}px`,
        height: `${size}px`,
        borderRadius: '50%',
        background:
          'radial-gradient(circle, rgba(60, 45, 50, 0.55), rgba(40, 30, 35, 0) 70%)'
      },
      [
        {
          transform: `translate(${x}px, ${y}px) scale(0.4)`,
          opacity: 0
        },
        {
          transform: `translate(${x}px, ${y - rise * 0.3}px) scale(1)`,
          opacity: 1,
          offset: 0.25
        },
        {
          transform: `translate(${x + random(-12, 12)}px, ${y - rise}px) scale(1.8)`,
          opacity: 0
        }
      ],
      {
        duration: random(800, 1100),
        delay: random(0, 250),
        easing: 'ease-out'
      }
    );
  }

  for (let i = 0; i < EMBER_COUNT; i++) {
    const size = Math.round(random(3, 6));
    const color = EMBER_COLORS[i % EMBER_COLORS.length];
    const x = rect.left + random(0.1, 0.9) * rect.width;
    const y = rect.top + random(0.3, 0.95) * rect.height;
    const rise = random(70, 170);
    const drift = random(-30, 30);
    // each sways once on its way up
    const sway = random(6, 14) * (Math.random() < 0.5 ? -1 : 1);
    spawnParticle(
      layer,
      {
        width: `${size}px`,
        height: `${size}px`,
        background: color,
        boxShadow: `0 0 ${size + 3}px ${color}`
      },
      [
        { transform: `translate(${x}px, ${y}px)`, opacity: 0 },
        {
          transform: `translate(${x + sway}px, ${y - rise * 0.3}px)`,
          opacity: 1,
          offset: 0.15
        },
        {
          transform: `translate(${x + drift - sway}px, ${y - rise * 0.7}px)`,
          opacity: 0.9,
          offset: 0.6
        },
        {
          transform: `translate(${x + drift}px, ${y - rise}px) scale(0.3)`,
          opacity: 0
        }
      ],
      {
        duration: random(700, 1300),
        delay: random(0, 450),
        easing: 'cubic-bezier(0.3, 0.6, 0.5, 1)'
      }
    );
  }
};
