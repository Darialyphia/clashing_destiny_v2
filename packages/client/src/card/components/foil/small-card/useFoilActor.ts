import type { MaybeRefOrGetter, Ref } from 'vue';
import type { SpriteData } from '@/assets';
import type { Nullable } from '@game/shared';
import {
  FoilActor,
  getFoilStage,
  type FoilActorOptions,
  type FoilActorState
} from './foilStage';

/** Draws a crystal foil in two canvases, as long as it is enabled and everything is mounted. */
export const useFoilActor = ({
  isEnabled,
  root,
  back,
  front,
  sprite,
  getState,
  onTilt
}: {
  isEnabled: MaybeRefOrGetter<boolean>;
  root: Readonly<Ref<Nullable<HTMLElement>>>;
  back: Readonly<Ref<Nullable<HTMLCanvasElement>>>;
  front: Readonly<Ref<Nullable<HTMLCanvasElement>>>;
  sprite: MaybeRefOrGetter<Nullable<SpriteData>>;
  getState: () => Omit<FoilActorState, 'sprite'>;
  onTilt?: FoilActorOptions['onTilt'];
}) => {
  const isActive = computed(
    () => toValue(isEnabled) && !!toValue(sprite) && getFoilStage() !== null
  );

  let actor: FoilActor | null = null;

  watch(
    [isActive, root, back, front, () => toValue(sprite)],
    ([active, rootEl, backEl, frontEl, spriteData], _, onCleanup) => {
      const stage = active ? getFoilStage() : null;
      if (!stage || !rootEl || !backEl || !frontEl || !spriteData) return;

      const created = new FoilActor({
        root: rootEl,
        back: backEl,
        front: frontEl,
        getState: () => ({ ...getState(), sprite: spriteData }),
        onTilt
      });
      actor = created;
      stage.sprites.acquire(spriteData);
      stage.add(created);

      onCleanup(() => {
        stage.remove(created);
        stage.sprites.release(spriteData);
        onTilt?.(0, 0, 0);
        actor = null;
      });
    },
    { immediate: true, flush: 'post' }
  );

  return { isActive, surge: () => actor?.surge() };
};
