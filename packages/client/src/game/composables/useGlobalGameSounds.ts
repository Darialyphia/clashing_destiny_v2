import {
  usePlaySound,
  useSoundEffect
} from '@/shared/composables/useSoundEffect';
import { useFxEvent } from './useGameClient';
import { FX_EVENTS } from '@game/engine/src/client/controllers/fx-controller';
import { CARD_KINDS } from '@game/engine/src/card/card.enums';

export const useGlobalGameSounds = () => {
  const passSound = useSoundEffect('pass');
  useFxEvent(FX_EVENTS.TURN_PASS, () => {
    passSound.value?.play();
  });
  useFxEvent(FX_EVENTS.TURN_END, () => {
    passSound.value?.stop();
  });

  const effectTriggeredSound = useSoundEffect('effect-triggered');
  useFxEvent(FX_EVENTS.CARD_EFFECT_TRIGGERED, () => {
    effectTriggeredSound.value?.play();
  });

  // The cards that land on the board play their sound there (see BoardCard): a spell never does.
  const playSound = usePlaySound();
  useFxEvent(FX_EVENTS.CARD_BEFORE_PLAY, event => {
    if (event.card.kind !== CARD_KINDS.SPELL) return;
    if (event.card.sounds?.play) playSound(event.card.sounds.play);
  });
  // a secret's sound would tell the opponent which one it is when it is set, so it waits for its trigger
  useFxEvent(FX_EVENTS.SECRET_TRIGGERED, event => {
    if (event.card.sounds?.play) playSound(event.card.sounds.play);
  });

  const cancelInteractionSound = useSoundEffect('cancel-interaction-low', {
    throttle: 500
  });
  const cancelInteractionSound2 = useSoundEffect('move-card-2', {
    volume: 0.5,
    throttle: 500
  });
  useFxEvent(FX_EVENTS.CANCEL_INTERACTION, () => {
    cancelInteractionSound.value?.play();
    cancelInteractionSound2.value?.play();
  });
  useFxEvent(FX_EVENTS.CANCEL_PLAY, () => {
    cancelInteractionSound.value?.play();
    cancelInteractionSound2.value?.play();
  });
};
