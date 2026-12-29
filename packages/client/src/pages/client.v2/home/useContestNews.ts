import { CONTEST_STATES } from '@game/api';
import type { CardBlueprint } from '@game/engine/src/card/card-blueprint';
import { FACTION_IDS } from '@game/engine/src/card/factions/factions';
import { RARITIES } from '@game/engine/src/card/card.enums';
import { designBlueprint, EMPTY_DESIGN } from '@/contest/card-design';
import {
  useContest,
  useContestResults
} from '@/contest/composables/useContest';

/** What the home page says about the contest, null when there is none and undefined while loading. */
export const useContestNews = () => {
  const { contest } = useContest();
  const { results } = useContestResults();

  const teaser: (CardBlueprint | null)[] = [
    null,
    designBlueprint('contest-teaser', {
      ...EMPTY_DESIGN,
      name: 'Your card',
      factionId: FACTION_IDS.NEUTRAL,
      rarity: RARITIES.LEGENDARY,
      spriteId: 'minions/z0r'
    }),
    null
  ];

  return computed(() => {
    if (!contest.value) return contest.value;
    const { name, state } = contest.value;
    const news = {
      title: name,
      to: { name: 'ClientV2Contest' as const },
      cards: teaser
    };
    if (state === CONTEST_STATES.JUDGING) {
      return { ...news, text: 'Vote for your favorite cards' };
    }
    if (state === CONTEST_STATES.FINISHED) {
      // the winner in the middle
      const [first, second, third] = results.value ?? [];
      const podium = [second, first, third]
        .filter(result => !!result)
        .map(({ id, card }) => designBlueprint(id, card));
      return {
        ...news,
        text: 'See the winners',
        cards: podium.length ? podium : teaser
      };
    }
    return { ...news, text: 'Make a card that could join the game' };
  });
};
