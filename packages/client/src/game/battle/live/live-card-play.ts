import { refAutoReset } from '@vueuse/core';
import { CARD_KINDS } from '@game/engine/src/card/card.enums';
import {
  usePlaySound,
  useSoundEffect
} from '@/shared/composables/useSoundEffect';
import { isPlaced, type HandCard } from '../battle';
import { SPARKS, spot } from '../useBattleFx';
import type { BattleParts } from '../useBattleParts';
import { BOARD, type CardPlay } from '../useCardPlay';
import { handCardOf } from './live-face';
import type { LiveGame } from './live-game';
import type { LiveSelection } from './live-targets';

/** In milliseconds: the board stays in sight until the card that was played has landed. */
const SETTLING = 420;

/**
 * The game is told that a card is played as soon as it's dragged: it answers with where it can go.
 * Letting go of it anywhere else takes that back.
 */
export const makeLiveCardPlay = (
  game: LiveGame,
  { impacts, fx }: Pick<BattleParts, 'impacts' | 'fx'>,
  selection: LiveSelection,
  /** why the player can't do anything now */
  whyWait: () => string | null
): CardPlay & {
  isHeld: (cardId: string) => boolean;
  /** the game doesn't let the player do what they just did: the card goes back to the hand */
  refuse: () => void;
} => {
  const { client, battle, kept, sent, landing, find } = game;
  const dragged = shallowRef<HandCard | null>(null);
  const aimedAt = ref<string | null>(null);
  const isSettling = refAutoReset(false, SETTLING);
  /** the card was let go before the game had answered */
  const takenBack = ref<string | null>(null);
  const playSound = usePlaySound();
  const aimSound = useSoundEffect('valid-drop', { volume: 0.6 });

  const cardOf = (id: string) => find.value.card(id);
  const isSpell = ({ face }: HandCard) => face.kind === CARD_KINDS.SPELL;
  /** Nothing to aim at: it resolves right after the game is told. */
  const isCast = (card: HandCard) =>
    isSpell(card) && cardOf(card.id)?.hasTargets === false;

  /** the card whose targets the game asks for, once it's done with what came before */
  const answered = ref<string | null>(null);
  const onAnswer = () => {
    const before = answered.value;
    answered.value = selection.sourceId.value;
    // the time ran out: the game went on without the player
    const isOver = !!before && before !== answered.value;
    if (isOver && before === dragged.value?.id) putDown();
  };
  const unsubscribe = [
    client.value.onUpdateCompleted(onAnswer),
    client.value.onInitialized(onAnswer)
  ];
  onUnmounted(() => unsubscribe.forEach(stop => stop()));

  const targets = computed(() => {
    const card = dragged.value;
    if (!card) return new Set<string>();
    if (isCast(card)) return new Set([BOARD]);
    return answered.value === card.id && selection.sourceId.value === card.id
      ? selection.targets.value
      : new Set<string>();
  });
  const waiting = computed<HandCard | null>(before => {
    const id = selection.sourceId.value;
    if (!id || dragged.value || sent.value === id) return null;
    if (takenBack.value === id || game.placeOf(id)) return null;
    const card = cardOf(id);
    if (!card) return null;
    return before?.id === id ? before : handCardOf(card, find.value);
  });

  const putDown = () => {
    dragged.value = null;
    aimedAt.value = null;
  };
  const takeBack = (id: string) => {
    if (selection.sourceId.value !== id) {
      takenBack.value = id;
      return;
    }
    const { canCancel } = selection.current.value!.ctx;
    // otherwise it waits at the side for its targets
    takenBack.value = canCancel ? id : null;
    if (!canCancel) return;
    game.markSending();
    client.value.cancelInteraction();
  };
  watch(selection.sourceId, id => {
    if (!id) takenBack.value = null;
    else if (takenBack.value === id) takeBack(id);
  });

  return {
    refuse: () => {
      const id = sent.value;
      putDown();
      if (!id) return;
      sent.value = null;
      landing.value = null;
      if (selection.sourceId.value === id) takeBack(id);
    },
    dragged,
    aimedAt,
    waiting,
    targets,
    isAsking: () => {
      const card = dragged.value;
      return !!card && !isCast(card) && answered.value !== card.id;
    },
    isHeld: id =>
      dragged.value?.id === id || sent.value === id || takenBack.value === id,
    isBoardShown: computed(() => !!dragged.value || isSettling.value),
    aimedCost: computed(() =>
      dragged.value && aimedAt.value ? dragged.value.cost : 0
    ),
    isAimingAtUnits: computed(
      () => !!dragged.value && isSpell(dragged.value) && !isCast(dragged.value)
    ),
    dropState: id => {
      if (aimedAt.value === id) return 'aimed';
      return targets.value.has(id) ? 'possible' : null;
    },
    whyNot: ({ id, face }) => {
      const card = cardOf(id);
      if (!card) return 'One moment';
      const reason = whyWait();
      if (reason) return reason;
      if (!card.canPlay) {
        return card.unplayableReason || "It can't be played now";
      }
      const hasPlace =
        face.kind !== CARD_KINDS.SECRET ||
        battle.value.fields.some(({ secret }) => !secret.mine);
      return hasPlace ? null : 'You already have a Secret at both battlefields';
    },
    canAfford: card => card.cost <= battle.value.players.mine.mana,
    pickUp: card => {
      const index = battle.value.players.mine.hand.findIndex(
        ({ id }) => id === card.id
      );
      const model = cardOf(card.id);
      if (!model || index < 0) return;
      dragged.value = card;
      takenBack.value = null;
      answered.value = null;
      playSound('card-drag-start');
      if (isCast(card)) return;
      kept.value = { id: card.id, index };
      client.value.declarePlayCard(model);
    },
    aim: targetId => {
      if (targetId === aimedAt.value) return;
      aimedAt.value = targetId;
      if (targetId) aimSound.value?.play();
    },
    cancel: () => {
      const card = dragged.value;
      if (!card) return;
      putDown();
      playSound('cancel-interaction-low');
      if (!isCast(card)) takeBack(card.id);
    },
    play: () => {
      const card = dragged.value;
      const targetId = aimedAt.value;
      if (!card) return;
      // the time can run out while it's dragged
      const isLate = isCast(card) && !!whyWait();
      if (isLate || !targetId || !targets.value.has(targetId)) {
        putDown();
        if (!isCast(card)) takeBack(card.id);
        return;
      }
      game.markSending();
      isSettling.value = true;
      if (isPlaced(card)) {
        // it's there right away, whatever it still has to do
        landing.value = { id: card.id, spaceId: targetId };
        impacts.showLanding(targetId, card.cost);
        fx.flow('.mana-reserve.mine .mana', spot(targetId), {
          colors: SPARKS.gold,
          count: 6 + card.cost * 4
        });
        playSound('play-card');
        playSound(card.face.sounds.play ?? 'play-card-2');
      }
      sent.value = card.id;
      if (isCast(card)) client.value.declarePlayCard(cardOf(card.id)!);
      else selection.pick(targetId);
      putDown();
    }
  };
};
