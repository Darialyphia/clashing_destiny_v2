import type { InjectionKey, Ref } from 'vue';
import { useSafeInject } from '@/shared/composables/useSafeInject';
import type { Refusal } from './useDrag';

export type BattleAbility = {
  id: string;
  label: string;
  manaCost: number;
  /** why it can't be used now, in words for the player */
  whyNot: string | null;
};
/** What the cards of the board can be used for, other than fighting. */
export type Abilities = {
  refusal: Ref<Refusal | null>;
  abilitiesOf: (spaceId: string) => BattleAbility[];
  use: (spaceId: string, abilityId: string) => void;
};
const ABILITIES_KEY = Symbol('abilities') as InjectionKey<Abilities>;

export const provideAbilities = (abilities: Abilities) =>
  provide(ABILITIES_KEY, abilities);
export const useAbilities = () => useSafeInject(ABILITIES_KEY);
