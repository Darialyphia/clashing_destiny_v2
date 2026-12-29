import type { InjectionKey } from 'vue';
import { refAutoReset } from '@vueuse/core';
import { useSafeInject } from '@/shared/composables/useSafeInject';
import {
  usePlaySound,
  useSoundEffect
} from '@/shared/composables/useSoundEffect';
import type { BattleSpace } from './battle';
import type { StagePoint } from './useBattleStage';
import { useDrag, useStageBoxes } from './useDrag';

/** In milliseconds: until everything is back in its place. */
const ACTING = 700;

export type OrderKind = 'move' | 'attack' | 'score';
/** What the units of the player can do, and how the game is told. */
export type OrderSource = {
  /** where a unit has to be dropped for each thing it can do: an empty space, an enemy, or a location */
  ordersOf: (spaceId: string) => Map<string, OrderKind>;
  /** why the card of a space can't be dragged now, in words for the player */
  whyNot: (space: BattleSpace) => string | null;
  /** the battlefields that the unit of a space can't go to, with why */
  closedFieldsOf: (spaceId: string) => Map<string, string>;
  give: (order: OrderKind, fromId: string, toId: string) => void;
};
type HeldUnit = {
  spaceId: string;
  /** where the arrow starts */
  from: StagePoint;
  element: HTMLElement;
};

/** Tells a minion what to do by dragging it: move to a space, attack an enemy, score at a location. */
const makeUnitOrders = (source: OrderSource) => {
  const { boxOf } = useStageBoxes();
  const playSound = usePlaySound();
  const aimSound = useSoundEffect('valid-drop', { volume: 0.6 });

  const held = shallowRef<HeldUnit | null>(null);
  const aimedAt = ref<string | null>(null);
  const isActing = refAutoReset(false, ACTING);
  const targets = computed(() =>
    held.value
      ? source.ordersOf(held.value.spaceId)
      : new Map<string, OrderKind>()
  );
  const letGo = () => {
    held.value = null;
    aimedAt.value = null;
  };
  const drag = useDrag<BattleSpace>({
    whyNot: source.whyNot,
    targets: () => targets.value,
    notTargets: ({ id }) => source.closedFieldsOf(id),
    onStart: ({ item, element }) => {
      const box = boxOf(element);
      held.value = {
        spaceId: item.id,
        element,
        from: {
          x: box.center.x,
          y: box.center.y - (box.bottom - box.top) * 0.1
        }
      };
      playSound('select');
    },
    onAim: id => {
      if (id === aimedAt.value) return;
      aimedAt.value = id;
      if (id) aimSound.value?.play();
    },
    onDrop: ({ id }) => {
      const unit = held.value;
      const order = targets.value.get(id);
      letGo();
      // it may not be possible any more: the time can run out while it's dragged
      if (!unit || !order) return;
      isActing.value = true;
      source.give(order, unit.spaceId, id);
    },
    onCancel: () => {
      letGo();
      playSound('cancel-interaction-low');
    }
  });

  return {
    held,
    refusal: drag.refusal,
    pointerAt: drag.pointerAt,
    onPointerDown: drag.onPointerDown,
    /** the board has to be in sight */
    isBoardShown: computed(() => !!held.value || isActing.value),
    aimedOrder: computed(() =>
      aimedAt.value ? (targets.value.get(aimedAt.value) ?? null) : null
    ),
    /** what the unit that is dragged can do there */
    orderAt: (id: string) => targets.value.get(id) ?? null,
    isAimed: (id: string) => aimedAt.value === id
  };
};

export type UnitOrders = ReturnType<typeof makeUnitOrders>;
const UNIT_ORDERS_KEY = Symbol('unit_orders') as InjectionKey<UnitOrders>;

export const provideUnitOrders = (source: OrderSource) => {
  const orders = makeUnitOrders(source);
  provide(UNIT_ORDERS_KEY, orders);
  return orders;
};
export const useUnitOrders = () => useSafeInject(UNIT_ORDERS_KEY);
