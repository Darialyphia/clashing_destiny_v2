<script setup lang="ts">
import type { CardViewModel } from '@game/engine/src/client/view-models/card.model';
import { FX_EVENTS } from '@game/engine/src/client/controllers/fx-controller';
import { CARD_LOCATIONS } from '@game/engine/src/card/card.enums';
import { waitFor } from '@game/shared';
import {
  useFxEvent,
  useGameClient,
  useGameState,
  useGameUi,
  useMyPlayer
} from '../composables/useGameClient';
import { useSoundEffect } from '@/shared/composables/useSoundEffect';
import DeclarationBeam from './DeclarationBeam.vue';
import {
  buildBeamPath,
  DECLARATION_COLORS,
  DECLARE_DURATION,
  liftMinion
} from './declarationFx';

// the attacker is back in its place before it winds up its lunge, without slowing the attack down
const RESOLVE_SETTLE_SPEED = 2;

const { client } = useGameClient();
const ui = useGameUi();
const state = useGameState();
const myPlayer = useMyPlayer();

const declareSound = useSoundEffect('valid-drop');

const color = ref<string>(DECLARATION_COLORS.ally);
const beamPath = ref<string | null>(null);
const isCancelled = ref(false);

let declared:
  | {
      attacker: string;
      target: string;
      lift: ReturnType<typeof liftMinion>;
      unmark: (isCancelled: boolean) => void;
    }
  | undefined;

/** Rings the target. It is part of the card, so it follows it wherever it goes. */
const markTarget = (target: HTMLElement) => {
  const ring = document.createElement('div');
  const rgb = `rgb(${color.value})`;
  Object.assign(ring.style, {
    position: 'absolute',
    inset: '-4px',
    border: `solid 3px ${rgb}`,
    borderRadius: 'var(--radius-2)',
    boxShadow: `0 0 14px ${rgb}, inset 0 0 14px ${rgb}`,
    pointerEvents: 'none',
    zIndex: '1'
  });
  target.appendChild(ring);
  ring.animate(
    [
      { opacity: 0.45, transform: 'translateZ(12px) scale(1)' },
      { opacity: 1, transform: 'translateZ(12px) scale(1.06)' }
    ],
    {
      duration: 400,
      easing: 'ease-in-out',
      iterations: Infinity,
      direction: 'alternate'
    }
  );

  return (isCancelled: boolean) => {
    if (isCancelled) ring.style.filter = 'grayscale(1) brightness(0.7)';
    ring
      .animate([{ opacity: 0 }], { duration: 250, fill: 'forwards' })
      .finished.catch(() => {})
      .finally(() => ring.remove());
  };
};

/** Ends the declaration: the attack resolves, or never happens when it is `cancelled`. */
const release = async (options: { cancelled: boolean; speed?: number }) => {
  if (!declared) return;
  const { lift, unmark } = declared;
  declared = undefined;
  isCancelled.value = options.cancelled;
  beamPath.value = null;
  unmark(options.cancelled);
  await lift.settle(options.speed);
};

// before the target is declared, which is what secrets and On Attack effects react to
useFxEvent(FX_EVENTS.BEFORE_DECLARE_ATTACK_TARGET, async event => {
  void release({ cancelled: false });

  const attacker = ui.value.DOMSelectors.cardOnBoard(event.attacker).element;
  const target = ui.value.DOMSelectors.cardOnBoard(event.target).element;
  const board = ui.value.DOMSelectors.board.element;
  if (!attacker || !target || !board) return;

  // the attack is on its way: the other minions it could have attacked are not highlighted anymore
  ui.value.unselect();

  const card = state.value.entities[event.attacker] as CardViewModel;
  color.value = card.player.equals(myPlayer.value)
    ? DECLARATION_COLORS.ally
    : DECLARATION_COLORS.enemy;
  isCancelled.value = false;
  beamPath.value = buildBeamPath(attacker, target, board);
  declareSound.value?.play();
  declared = {
    attacker: event.attacker,
    target: event.target,
    lift: liftMinion(attacker, color.value),
    unmark: markTarget(target)
  };
  await waitFor(DECLARE_DURATION);
});

useFxEvent(FX_EVENTS.BEFORE_RESOLVE_COMBAT, () =>
  release({ cancelled: false, speed: RESOLVE_SETTLE_SPEED })
);

const isDeclared = (cardId: string) =>
  cardId === declared?.attacker || cardId === declared?.target;

useFxEvent(FX_EVENTS.CARD_BEFORE_DESTROY, event => {
  if (isDeclared(event.card)) void release({ cancelled: true });
});
useFxEvent(FX_EVENTS.CARD_BEFORE_CHANGE_LOCATION, event => {
  if (isDeclared(event.card)) void release({ cancelled: true });
});
useFxEvent(FX_EVENTS.CARD_BEFORE_MOVE, event => {
  if (!isDeclared(event.card)) return;
  // the attack only fizzles off the battlefields, but the beam does not follow a minion that moves
  void release({ cancelled: event.to.position.zone === CARD_LOCATIONS.BASE });
});
// it fizzled or was aborted
useFxEvent(FX_EVENTS.COMBAT_ENDED, () => {
  void release({ cancelled: true });
});

onUnmounted(
  client.value.onUpdateCompleted(() => {
    if (!declared) return;
    if (state.value.combat.attacker === declared.attacker) {
      // the attack waits for a player's choice: CombatArrows points at the target from now on
      beamPath.value = null;
    } else {
      void release({ cancelled: true });
    }
  })
);
onUnmounted(() => void release({ cancelled: false }));
</script>

<template>
  <DeclarationBeam
    :path="beamPath"
    :color="color"
    :is-cancelled="isCancelled"
  />
</template>
