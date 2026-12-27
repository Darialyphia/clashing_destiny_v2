import { FACTION_IDS } from '@game/engine/src/card/factions/factions';

/** The colour of a faction, and the minion that stands for it when a deck has none to show. */
export const FACTION_LOOKS: Record<
  string,
  { accent: string; championId: string }
> = {
  [FACTION_IDS.LYONAR]: { accent: '#ffd36b', championId: 'argeon-highmane' },
  [FACTION_IDS.SONGHAI]: { accent: '#ff6a55', championId: 'kaleos-xaan' },
  [FACTION_IDS.VETRUVIAN]: {
    accent: '#ffb547',
    championId: 'zirix-starstrider'
  },
  [FACTION_IDS.ABYSSIAN]: {
    accent: '#c06bff',
    championId: 'lilithe-blightchaser'
  },
  [FACTION_IDS.MAGMAR]: { accent: '#57e08a', championId: 'vaath-the-immortal' },
  [FACTION_IDS.VANAR]: { accent: '#7fd4ff', championId: 'argeon-highmane' }
};
