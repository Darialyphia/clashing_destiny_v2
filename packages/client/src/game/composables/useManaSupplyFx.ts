import gsap from 'gsap';
import type { MaybeRefOrGetter, ShallowRef } from 'vue';
import { isDefined } from '@game/shared';
import { FX_EVENTS } from '@game/engine/src/client/controllers/fx-controller';
import type { PlayerViewModel } from '@game/engine/src/client/view-models/player.model';
import { useSoundEffect } from '@/shared/composables/useSoundEffect';
import { GAME_FX_LAYER_ID } from '../components/BoardCard/deathFx';
import { useFxEvent, useGameUi } from './useGameClient';

const MAX_MOTES = 20;
// the cards of the hand release their Supply one after the other, from left to right
const SOURCE_STAGGER = 0.09;
const MOTE_STAGGER = 0.06;
const TRAVEL_DURATION = { min: 0.55, max: 0.75 };
const GOLD = '255, 206, 84';
const SPARK_COLORS = ['#fffbe6', '#ffe58a', '#ffd04d', '#ffb02e'];
// how often a flying mote leaves a spark behind it, in seconds
const TRAIL_INTERVAL = 0.03;

type Point = { x: number; y: number };
type Source = { el: HTMLElement; supply: number };

const random = gsap.utils.random;

// cards slide to their slot when the hand changes, like when the turn's draw lands:
// how far the card containing `el` still has to go to reach its slot
const distanceToHandSlot = (el: HTMLElement) => {
  const card = el.closest<HTMLElement>('[data-hand-card]');
  if (!card) return 0;
  const slotX = parseFloat(card.style.getPropertyValue('--x'));
  const { transform } = getComputedStyle(card);
  if (Number.isNaN(slotX) || transform === 'none') return 0;
  return slotX - new DOMMatrixReadOnly(transform).m41;
};

const getCenter = (el: HTMLElement): Point => {
  const rect = el.getBoundingClientRect();
  return {
    x: rect.left + rect.width / 2 + distanceToHandSlot(el),
    // the opponent's hand sits partly off screen, the motes have to start where they can be seen
    y: gsap.utils.clamp(12, window.innerHeight - 12, rect.top + rect.height / 2)
  };
};

const createParticle = (
  layer: HTMLElement,
  style: Partial<CSSStyleDeclaration>
) => {
  const particle = document.createElement('div');
  Object.assign(particle.style, {
    position: 'absolute',
    top: '0',
    left: '0',
    pointerEvents: 'none',
    borderRadius: '50%',
    ...style
  });
  layer.appendChild(particle);
  return particle;
};

// a short-lived particle that removes itself once its animation ends
const spawnParticle = (
  layer: HTMLElement,
  style: Partial<CSSStyleDeclaration>,
  keyframes: Keyframe[],
  options: KeyframeAnimationOptions
) => {
  const particle = createParticle(layer, style);
  particle
    .animate(keyframes, { fill: 'both', ...options })
    .finished.catch(() => {})
    .finally(() => particle.remove());
};

const spawnSpark = (
  layer: HTMLElement,
  at: Point,
  spread: number,
  rise: number
) => {
  const size = Math.round(random(3, 6));
  const color = SPARK_COLORS[Math.floor(random(0, SPARK_COLORS.length))];
  const x = at.x + random(-spread, spread);
  const y = at.y + random(-spread, spread);
  spawnParticle(
    layer,
    {
      width: `${size}px`,
      height: `${size}px`,
      background: color,
      boxShadow: `0 0 ${size + 4}px ${color}`
    },
    [
      { transform: `translate(${x}px, ${y}px)`, opacity: 1 },
      {
        transform: `translate(${x + random(-8, 8)}px, ${y - rise}px) scale(0.2)`,
        opacity: 0
      }
    ],
    { duration: random(350, 650), easing: 'ease-out' }
  );
};

// a golden glow swelling around a point, then fading
const spawnFlare = (
  layer: HTMLElement,
  at: Point,
  size: number,
  duration: number
) => {
  spawnParticle(
    layer,
    {
      width: `${size}px`,
      height: `${size}px`,
      background: `radial-gradient(circle, rgba(255, 250, 225, 0.95), rgba(${GOLD}, 0.6) 35%, rgba(${GOLD}, 0) 70%)`,
      mixBlendMode: 'screen'
    },
    [
      {
        transform: `translate(${at.x - size / 2}px, ${at.y - size / 2}px) scale(0.3)`,
        opacity: 0
      },
      {
        transform: `translate(${at.x - size / 2}px, ${at.y - size / 2}px) scale(1)`,
        opacity: 1,
        offset: 0.3
      },
      {
        transform: `translate(${at.x - size / 2}px, ${at.y - size / 2}px) scale(1.4)`,
        opacity: 0
      }
    ],
    { duration, easing: 'ease-out' }
  );
};

/**
 * Golden motes fly from the cards in the hand of `player` to its mana counter when Mana is set at the start of the turn,
 * one per mana point (fewer when there are many), and the counter ticks up as they land.
 * While it plays, `displayedMana` is the value to show on the counter instead of the player's mana.
 */
export const useManaSupplyFx = (
  player: MaybeRefOrGetter<PlayerViewModel>,
  counter: Readonly<ShallowRef<HTMLElement | null>>
) => {
  const ui = useGameUi();
  const displayedMana = ref<number | null>(null);

  const releaseSound = useSoundEffect('supply-card', {
    rateVariance: 0.08,
    throttle: 70,
    volume: 0.6
  });

  // the cards that supplied the mana, and how much each gave
  const getSources = (amount: number): Source[] => {
    const { id, handSlots } = toValue(player);
    const hand = ui.value.DOMSelectors.hand(id).element;
    if (!hand) return [];

    const slots = handSlots
      .map(slot => {
        const el = hand.querySelector<HTMLElement>(
          `[data-hand-card="${slot.cardId}"]`
        );
        return el ? { el, card: slot.card } : null;
      })
      .filter(isDefined);
    if (!slots.length) return [];

    const supplies = slots.map(slot => slot.card?.manaSupply ?? null);
    const knownTotal = supplies.every(isDefined)
      ? supplies.reduce((total, supply) => total + supply, 0)
      : null;
    if (knownTotal === amount) {
      return slots
        .map((slot, index) => ({
          el: slot.el.querySelector<HTMLElement>('.supply') ?? slot.el,
          supply: supplies[index]!
        }))
        .filter(source => source.supply > 0);
    }

    // the event only gives the total: the opponent's hidden cards don't tell what they supplied,
    // so it is spread evenly over the hand
    return slots
      .map((slot, index) => ({
        el: slot.el,
        supply:
          Math.floor(amount / slots.length) +
          (index < amount % slots.length ? 1 : 0)
      }))
      .filter(source => source.supply > 0);
  };

  const play = (amount: number) => {
    const layer = document.getElementById(GAME_FX_LAYER_ID);
    const counterEl = counter.value;
    const sources = getSources(amount);
    if (!layer || !counterEl || !sources.length) return Promise.resolve();

    // one entry per mana point, telling which source it comes from
    const points = sources.flatMap((source, index) =>
      Array.from({ length: source.supply }, () => index)
    );
    const moteCount = Math.min(points.length, MAX_MOTES);
    const moteSources = Array.from(
      { length: moteCount },
      (_, index) =>
        points[Math.floor(((index + 0.5) * points.length) / moteCount)]
    );

    const sourcePoints = sources.map(source => getCenter(source.el));
    const to = getCenter(counterEl);

    const tl = gsap.timeline();
    displayedMana.value = 0;

    sources.forEach((_, index) => {
      const at = index * SOURCE_STAGGER;
      tl.call(
        () => {
          releaseSound.value?.play();
          spawnFlare(layer, sourcePoints[index], 60, 600);
          for (let i = 0; i < 10; i++)
            spawnSpark(layer, sourcePoints[index], 16, 30);
        },
        undefined,
        at
      );
    });

    const motesPerSource = new Map<number, number>();
    const flights = moteSources.map(sourceIndex => {
      const order = motesPerSource.get(sourceIndex) ?? 0;
      motesPerSource.set(sourceIndex, order + 1);
      const departAt = sourceIndex * SOURCE_STAGGER + order * MOTE_STAGGER;
      const travel = random(TRAVEL_DURATION.min, TRAVEL_DURATION.max);
      return { sourceIndex, departAt, landAt: departAt + travel, travel };
    });

    // the counter ticks up in the order the motes land, ending on the amount
    const landingOrder = flights
      .map((flight, index) => ({ index, landAt: flight.landAt }))
      .sort((a, b) => a.landAt - b.landAt);
    const lastLandAt = landingOrder.at(-1)!.landAt;

    const motes: HTMLElement[] = [];
    landingOrder.forEach(({ index }, rank) => {
      const { sourceIndex, departAt, landAt, travel } = flights[index];
      const from = {
        x: sourcePoints[sourceIndex].x + random(-8, 8),
        y: sourcePoints[sourceIndex].y + random(-8, 8)
      };

      // the motes fan out on both sides of the straight line, so they don't fly in a single file
      const dx = to.x - from.x;
      const dy = to.y - from.y;
      const length = Math.hypot(dx, dy) || 1;
      const bend = random(-0.35, 0.35) * length;
      const control = {
        x: from.x + dx * 0.4 - (dy / length) * bend,
        y: from.y + dy * 0.4 + (dx / length) * bend
      };

      const size = random(13, 18);
      const mote = createParticle(layer, {
        width: `${size}px`,
        height: `${size}px`,
        background: `radial-gradient(circle, #fffdf2, rgba(${GOLD}, 1) 45%, rgba(${GOLD}, 0) 75%)`,
        boxShadow: `0 0 14px 6px rgba(${GOLD}, 0.9), 0 0 32px 12px rgba(${GOLD}, 0.35)`,
        visibility: 'hidden'
      });
      motes.push(mote);
      // the motion path starts from the mote's current position
      gsap.set(mote, { x: from.x, y: from.y, xPercent: -50, yPercent: -50 });

      let lastSparkAt = 0;
      tl.fromTo(
        mote,
        { scale: 0, autoAlpha: 1 },
        {
          scale: 1,
          duration: 0.12,
          ease: 'back.out(3)',
          immediateRender: false
        },
        departAt
      );
      tl.to(
        mote,
        {
          motionPath: { path: [control, to], curviness: 1.2 },
          duration: travel,
          ease: 'power2.in',
          onUpdate() {
            const time = tl.time();
            if (time - lastSparkAt < TRAIL_INTERVAL) return;
            lastSparkAt = time;
            spawnSpark(
              layer,
              {
                x: Number(gsap.getProperty(mote, 'x')),
                y: Number(gsap.getProperty(mote, 'y'))
              },
              3,
              6
            );
          }
        },
        departAt
      );
      tl.to(mote, { scale: 0.2, autoAlpha: 0, duration: 0.08 }, landAt);

      const value = Math.round((amount * (rank + 1)) / moteCount);
      const isLast = rank === moteCount - 1;
      tl.call(
        () => {
          displayedMana.value = value;
          spawnFlare(layer, to, isLast ? 140 : 70, isLast ? 700 : 350);
          if (isLast) {
            for (let i = 0; i < 14; i++) spawnSpark(layer, to, 18, 36);
          }
        },
        undefined,
        landAt
      );
      tl.fromTo(
        counterEl,
        { scale: isLast ? 1.6 : 1.25 },
        {
          scale: 1,
          duration: isLast ? 0.5 : 0.2,
          ease: isLast ? 'elastic.out(1.2, 0.4)' : 'power2.out',
          immediateRender: false
        },
        landAt
      );
    });

    return new Promise<void>(resolve => {
      tl.call(
        () => {
          motes.forEach(mote => mote.remove());
          gsap.set(counterEl, { clearProps: 'transform' });
          displayedMana.value = null;
          resolve();
        },
        undefined,
        Math.max(lastLandAt + 0.5, tl.duration())
      );
    });
  };

  useFxEvent(FX_EVENTS.PLAYER_AFTER_SET_MANA, event => {
    if (event.player !== toValue(player).id || event.amount <= 0) return;
    // both players' mana is set at the same time: not waiting lets their motes fly together
    void play(event.amount);
  });

  return { displayedMana };
};
