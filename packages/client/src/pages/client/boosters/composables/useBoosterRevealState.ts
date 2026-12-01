import { onScopeDispose, ref, watch, type ComputedRef, type Ref } from 'vue';
import gsap from 'gsap';
import { RARITIES } from '@game/engine/src/card/card.enums';
import type { BoosterPackCardEntry, DealingStatus } from './useBoosterPack';
import { unrefElement } from '@vueuse/core';

// Matches the .booster-card flip transition in BoosterPackContent.vue.
const REROLL_FLIP_DOWN_MS = 400;
const REROLL_DEAL_OUT_MS = 200;
const REROLL_DEAL_IN_MS = 300;
const REROLL_REVEAL_BEAT_MS = 700;

const wait = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

export function useBoosterRevealState(
  cards: ComputedRef<BoosterPackCardEntry[]>,
  dealingStatus: Ref<DealingStatus>,
  wrapperRefs: Ref<Array<HTMLElement | null>>,
  containerRef: Ref<HTMLElement | null>,
  triggerPixiExplosion: (x: number, y: number) => void
) {
  const flippedCards = ref<Set<number>>(new Set());
  const isSweeping = ref(false);
  const boosterId = ref(0);
  // Cards being rerolled stay in flippedCards (so the layout and the reveal
  // controls leave them alone) but are shown face down until their re-reveal.
  const rerollingCards = ref<Set<number>>(new Set());

  const isRevealed = (index: number) =>
    flippedCards.value.has(index) && !rerollingCards.value.has(index);
  const isCardRerolling = (index: number) => rerollingCards.value.has(index);

  const triggerLegendaryShake = () => {
    if (!containerRef.value) return;
    gsap.fromTo(
      containerRef.value,
      { x: 0, y: 0 },
      {
        x: () => (Math.random() - 0.5) * 30,
        y: () => (Math.random() - 0.5) * 30,
        duration: 0.05,
        repeat: 10,
        yoyo: true,
        clearProps: 'x,y',
        ease: 'power1.inOut',
        onComplete: () => {
          console.log('Legendary shake complete');
        }
      }
    );
  };

  const getCardElement = (index: number) =>
    wrapperRefs.value
      .map(el => unrefElement(el))
      .find(el => el?.id === `booster-card-${index}`);

  const playRevealEffects = (index: number) => {
    const card = cards.value[index];

    if (card?.blueprint.rarity === RARITIES.LEGENDARY) {
      triggerLegendaryShake();
      const target = getCardElement(index);
      if (target) {
        const rect = target.getBoundingClientRect();
        triggerPixiExplosion(
          rect.left + rect.width / 2,
          rect.top + rect.height / 2
        );
      }
    }
  };

  const reveal = (index: number) => {
    if (dealingStatus.value !== 'done' || flippedCards.value.has(index)) return;

    flippedCards.value.add(index);
    playRevealEffects(index);
  };

  let isDisposed = false;
  onScopeDispose(() => {
    isDisposed = true;
  });

  const dealCard = (index: number, direction: 'in' | 'out') => {
    const target = getCardElement(index);
    if (!target) return;
    if (direction === 'out') {
      gsap.to(target, {
        y: -80,
        opacity: 0,
        duration: REROLL_DEAL_OUT_MS / 1000,
        ease: 'power2.in'
      });
    } else {
      gsap.fromTo(
        target,
        { y: -80, opacity: 0 },
        {
          y: 0,
          opacity: 1,
          duration: REROLL_DEAL_IN_MS / 1000,
          ease: 'power2.out',
          clearProps: 'y,opacity'
        }
      );
    }
  };

  /**
   * Turns a face-up card face down and deals it out, lets `replace` swap the
   * card while it is hidden (start any request before calling this to overlap
   * the animation), deals it back in face down, then flips it up with the
   * usual reveal effects.
   * `replace` resolves to false when the reroll failed: the original card is
   * dealt back and flips up without the reveal effects.
   */
  const playRerollAnimation = async (
    index: number,
    replace: () => Promise<boolean>
  ) => {
    if (!isRevealed(index)) return;
    const currentBoosterId = boosterId.value;
    const isStale = () => isDisposed || boosterId.value !== currentBoosterId;

    rerollingCards.value.add(index);
    await wait(REROLL_FLIP_DOWN_MS);
    if (isStale()) return;
    dealCard(index, 'out');
    await wait(REROLL_DEAL_OUT_MS);
    if (isStale()) return;
    const isReplaced = await replace();
    if (isStale()) return;

    dealCard(index, 'in');
    await wait(isReplaced ? REROLL_REVEAL_BEAT_MS : REROLL_DEAL_IN_MS);
    if (isStale()) return;

    rerollingCards.value.delete(index);
    if (isReplaced) playRevealEffects(index);
  };

  const onCardHover = (index: number) => {
    if (
      isSweeping.value &&
      dealingStatus.value === 'done' &&
      !flippedCards.value.has(index)
    ) {
      reveal(index);
    }
  };

  watch(cards, () => {
    flippedCards.value.clear();
    rerollingCards.value.clear();
    boosterId.value += 1;
  });

  return {
    flippedCards,
    isSweeping,
    boosterId,
    isRevealed,
    isCardRerolling,
    reveal,
    playRerollAnimation,
    onCardHover
  };
}
