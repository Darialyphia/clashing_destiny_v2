import type { InjectionKey, Ref } from 'vue';
import { useSafeInject } from '@/shared/composables/useSafeInject';
import type { BattleSide, CardFace } from './battle';

export type LogToken =
  | string
  | { card: CardFace; side: BattleSide }
  | { text: string; tone: 'damage' | 'heal' | 'points' };
/** What a player did, or what came out of it. */
export type LogEntry = {
  id: number | string;
  turn: number;
  side: BattleSide | null;
  icon: string;
  tokens: LogToken[];
  isConsequence: boolean;
  /** the card that did it: nothing when it's hidden, and undefined when there is none */
  subject?: CardFace | null;
};
const RECENT = 6;

export type BattleLog = {
  entries: Readonly<Ref<LogEntry[]>>;
  /** what was done with a card, the last one first */
  recent: Readonly<Ref<LogEntry[]>>;
};
const LOG_KEY = Symbol('battle_log') as InjectionKey<BattleLog>;

export const provideBattleLog = (entries: Readonly<Ref<LogEntry[]>>) =>
  provide(LOG_KEY, {
    entries,
    recent: computed(() =>
      entries.value
        .filter(entry => !entry.isConsequence && entry.subject !== undefined)
        .slice(-RECENT)
        .reverse()
    )
  });
export const useBattleLog = () => useSafeInject(LOG_KEY);
