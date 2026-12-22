import { waitFor } from '@game/shared';
import { until, usePreferredReducedMotion } from '@vueuse/core';
import { FX_EVENTS } from '@game/engine/src/client/controllers/fx-controller';
import type { CardViewModel } from '@game/engine/src/client/view-models/card.model';
import {
  useFxEvent,
  useGameClient,
  useGameState,
  useGameUi
} from '../../composables/useGameClient';
import { useSoundEffect } from '@/shared/composables/useSoundEffect';
import {
  burstParticles,
  createLunge,
  flashHit,
  getLocalOffset,
  impactBurst,
  knockBack,
  normalize,
  raiseAbove,
  STRUCK_LEVEL,
  type Direction
} from './combatFx';
import {
  damageShakeStrength,
  shakeScreen
} from '../../composables/useScreenShake';

const SECRET_TRIGGERED_MARK_DURATION = 1000;
// the longest a hit's particles fly
const STRUCK_RAISE_DURATION = 700;
// the longest the FX queue waits for a card's animation: past it, the animation is taken as over
const SEQUENCE_END_TIMEOUT = 6000;

type SequenceEndCallback = (ctx: { animationSequence: string[] }) => void;

export const useBoardCardFxEvents = (
  card: CardViewModel,
  unitEl: Ref<HTMLElement | null>,
  {
    onPlay,
    onAttack,
    onDestroy,
    onVanish,
    onHit,
    onDamaged,
    onSequenceEnd
  }: {
    onPlay: (
      el: HTMLElement,
      options: { onComplete: () => void }
    ) => Promise<void> | undefined;
    onAttack: () => void;
    onDestroy: () => void;
    /** once its death animation has played, the destroyed card leaves the board */
    onVanish: () => Promise<void>;
    onHit: () => void;
    /** at the moment of impact */
    onDamaged: (amount: number) => void;
    onSequenceEnd: (cb: SequenceEndCallback) => () => void;
  }
) => {
  const isBeingPlayed = ref(false);

  /**
   * Calls `start`, if any, and resolves once the card's animation ends. The FX queue waits on it,
   * so it never waits forever: it also resolves after a while, and when the card leaves the board.
   */
  const pendingWaits = new Set<() => void>();
  const waitForSequenceEnd = (start?: () => void) =>
    new Promise<void>(resolve => {
      const done = () => {
        stop();
        clearTimeout(timeout);
        pendingWaits.delete(done);
        resolve();
      };
      // listen first: an animation the card does not have ends at once
      const stop = onSequenceEnd(done);
      const timeout = setTimeout(done, SEQUENCE_END_TIMEOUT);
      pendingWaits.add(done);
      start?.();
    });
  onUnmounted(() => [...pendingWaits].forEach(done => done()));

  useFxEvent(FX_EVENTS.CARD_AFTER_PLAY, async event => {
    if (event.card.id !== card.id) return;
    if (!unitEl.value) return;

    isBeingPlayed.value = true;
    await onPlay(unitEl.value, {
      onComplete: () => {
        isBeingPlayed.value = false;
      }
    });
  });

  const ui = useGameUi();
  const reducedMotion = usePreferredReducedMotion();
  const isMotionReduced = () => reducedMotion.value === 'reduce';
  const boardCardElement = (cardId: string) =>
    document.querySelector<HTMLElement>(
      ui.value.DOMSelectors.cardOnBoard(cardId).selector
    );

  // --- dealing combat damage: the attacker lunges at its target ---------------------------

  const isAttacking = ref(false);
  const attackSound = useSoundEffect(card.sounds.attack ?? 'attack-swing');
  const dealDamageSound = useSoundEffect(card.sounds.dealDamage ?? 'attack');
  let lunge: ReturnType<typeof createLunge> | undefined;
  useFxEvent(FX_EVENTS.CARD_BEFORE_DEAL_COMBAT_DAMAGE, async event => {
    if (event.card !== card.id) return;
    if (!unitEl.value) return;
    const target = boardCardElement(event.target);

    isAttacking.value = true;
    lunge?.snapBack();
    lunge =
      target && !isMotionReduced()
        ? createLunge(
            unitEl.value,
            target,
            ui.value.DOMSelectors.boardInner.element
          )
        : undefined;
    // it draws back and dashes at its target...
    await lunge?.windUp();
    attackSound.value?.play();
    await lunge?.strike();
    // ...attacks it there, and holds while the target takes the hit
    await waitForSequenceEnd(onAttack);
    dealDamageSound.value?.play();
  });

  useFxEvent(FX_EVENTS.CARD_AFTER_DEAL_COMBAT_DAMAGE, async event => {
    if (event.card !== card.id) return;
    lunge?.snapBack();
    lunge = undefined;
    isAttacking.value = false;
  });
  // a card leaving the board mid-lunge never hears its attack end: its containers must not stay raised
  onUnmounted(() => lunge?.snapBack());

  // --- taking damage: a flash, a knockback, a burst of blood and the number -----------------

  const isTakingDamage = ref(false);
  const latestDamageAmount = ref<number | null>(null);
  // away from the blow, in the card's own pixels: the damage number flies that way
  const latestDamageDirection = ref<Direction | null>(null);
  // counts the hits, so a second hit within the first one's number pops a new one
  const damageHitCount = ref(0);
  let clearDamageTimeout: ReturnType<typeof setTimeout> | undefined;
  const takeDamageSounds = (
    card.sounds.takeDamage ? [card.sounds.takeDamage] : ['hit', 'hit-2']
  ).map(id => useSoundEffect(id));
  useFxEvent(FX_EVENTS.CARD_BEFORE_TAKE_DAMAGE, async event => {
    if (event.card !== card.id) return;
    if (!unitEl.value) return;
    const el = unitEl.value;
    const sprite = el.querySelector<HTMLElement>('.sprite');
    const source = boardCardElement(event.source);
    const direction =
      source && source !== el ? normalize(getLocalOffset(source, el)) : null;
    const amount = event.amount;

    isTakingDamage.value = true;
    takeDamageSounds.forEach(sound => sound.value?.play());

    latestDamageAmount.value = amount;
    latestDamageDirection.value = direction;
    damageHitCount.value++;
    clearTimeout(clearDamageTimeout);
    clearDamageTimeout = setTimeout(() => {
      latestDamageAmount.value = null;
    }, 1000);
    onDamaged(amount);

    if (!isMotionReduced()) {
      // its particles and knockback spill over its neighbours
      const lower = raiseAbove(
        el,
        ui.value.DOMSelectors.boardInner.element,
        STRUCK_LEVEL
      );
      setTimeout(lower, STRUCK_RAISE_DURATION);
      if (amount > 0) {
        impactBurst(el, direction, amount);
        burstParticles(el, amount, direction);
        shakeScreen(damageShakeStrength(amount));
      }
      void knockBack(el, direction ?? { x: 0, y: 1 }, amount);
    }
    await flashHit(sprite);
    isTakingDamage.value = false;

    await waitForSequenceEnd(onHit);
  });
  onUnmounted(() => clearTimeout(clearDamageTimeout));

  const isGettingHealed = ref(false);
  const latestHealAmount = ref<number | null>(null);
  useFxEvent(FX_EVENTS.MINION_AFTER_HEAL, async event => {
    if (event.card.id !== card.id) return;

    if (!unitEl.value) return;
    isGettingHealed.value = true;

    latestHealAmount.value = event.amount;
    setTimeout(() => {
      latestHealAmount.value = null;
    }, 1000);

    unitEl.value.addEventListener(
      'animationend',
      () => {
        isGettingHealed.value = false;
      },
      { once: true }
    );

    await until(isGettingHealed).toBe(false);
    await waitForSequenceEnd();
  });

  // a scoring minion is exhausted right before scoring, but only shows it once its influence
  // has been transferred, which the battlefield plays on PRE_AFTER_SCORE
  const isScoring = ref(false);
  useFxEvent(FX_EVENTS.PRE_BEFORE_SCORE, async event => {
    if (event.card !== card.id) return;
    isScoring.value = true;
  });
  useFxEvent(FX_EVENTS.AFTER_SCORE, async event => {
    if (event.card !== card.id) return;
    isScoring.value = false;
  });

  // the scoring never resolved, for example the minion was moved away by a secret
  const { client } = useGameClient();
  const state = useGameState();
  onUnmounted(
    client.value.onUpdateCompleted(() => {
      if (state.value.scoring.scoringCard !== card.id) isScoring.value = false;
    })
  );

  useFxEvent(FX_EVENTS.CARD_WAKE_UP, async event => {
    if (event.card !== card.id) return;
    card.update({ isExhausted: false });
  });

  useFxEvent(FX_EVENTS.CARD_EXHAUST, async event => {
    if (event.card !== card.id) return;
    card.update({ isExhausted: true });
  });

  const deathSound = useSoundEffect(card.sounds.death);
  useFxEvent(FX_EVENTS.CARD_BEFORE_DESTROY, async event => {
    if (event.card !== card.id) return;
    deathSound.value?.play();
    await waitForSequenceEnd(onDestroy);
    await onVanish();
  });

  // a secret's "!" mark: the FX queue waits for it, so the full card (see TriggeredSecret.vue) only shows after
  const isSecretTriggering = ref(false);
  useFxEvent(FX_EVENTS.PRE_SECRET_TRIGGERED, async event => {
    if (event.card.id !== card.id) return;

    isSecretTriggering.value = true;
    await waitFor(SECRET_TRIGGERED_MARK_DURATION);
    isSecretTriggering.value = false;
  });

  return {
    isBeingPlayed,
    isSecretTriggering,
    isScoring,
    isAttacking,
    isTakingDamage,
    isGettingHealed,
    latestDamageAmount,
    latestDamageDirection,
    damageHitCount,
    latestHealAmount
  };
};
