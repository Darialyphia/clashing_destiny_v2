import { domToPng } from 'modern-screenshot';
import { useStage } from '@/client-v2/composables/useStage';
import { useToast } from '@/ui/composables/useToast';

const nextFrame = () =>
  new Promise<void>(resolve => requestAnimationFrame(() => resolve()));

/** Saves an element as a picture. `isPosing` is true meanwhile: what is only for the player can hide. */
export const useDeckImage = () => {
  const { scale } = useStage();
  const { add: addToast } = useToast();
  const isPosing = ref(false);

  const save = async (el: HTMLElement, name: string, background: string) => {
    if (isPosing.value) return;
    isPosing.value = true;
    try {
      await nextTick();
      // the cards come in one by one
      while (el.querySelector('.card-tile:empty')) await nextFrame();
      const link = document.createElement('a');
      link.href = await domToPng(el, {
        // as large as on a 1080p screen, whatever this one is
        scale: 1 / scale.value,
        style: { background },
        // the library doesn't know backface-visibility: the backs would hide the cards
        filter: node =>
          !(node instanceof Element && node.classList.contains('card-back'))
      });
      link.download = `${name}.png`;
      link.click();
    } catch (error) {
      console.error(error);
      addToast({ title: 'The image could not be saved', variant: 'error' });
    } finally {
      isPosing.value = false;
    }
  };

  return { isPosing, save };
};
