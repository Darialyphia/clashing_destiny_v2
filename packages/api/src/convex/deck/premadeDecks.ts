import { FACTION_IDS, type DeckFactionId } from '@game/engine/src/card/factions/factions';
import { collectableCards } from '@game/engine/src/generated/cards';

type CollectableCardId = keyof typeof collectableCards;

type PremadeDeck = {
  id: string;
  isGrantedOnAccountCreation: boolean;
  name: string;
  factionId: DeckFactionId;
  coverBlueprintId: string;
  mainDeck: Array<{
    blueprintId: string;
    copies: number;
    isFoil: boolean;
  }>;
};

const toDeckCards = (copiesById: Partial<Record<CollectableCardId, number>>) =>
  Object.entries(copiesById).map(([blueprintId, copies]) => ({
    blueprintId,
    copies,
    isFoil: false
  }));

// Starter decks are 1 legendary / 2 epics / 7 rares / 20 commons, plus 4 locations.
export const premadeDecks: PremadeDeck[] = [
  {
    id: 'lyonar-starter',
    isGrantedOnAccountCreation: true,
    name: 'Lyonar Starter',
    factionId: FACTION_IDS.LYONAR,
    coverBlueprintId: 'argeon-highmane',
    mainDeck: toDeckCards({
      // legendary
      'argeon-highmane': 1,
      // epics
      peacekeeper: 1,
      circleOfLife: 1,
      // rares
      tempest: 2,
      solarius: 2,
      'war-judicator': 1,
      'arclyte-regalia': 1,
      'dynasty-standard': 1,
      // commons
      trueStrike: 2,
      aegisBarrier: 2,
      steadfastVigil: 1,
      'healing-mystic': 2,
      'windblade-adept': 2,
      'last-stand': 2,
      'primus-fist': 2,
      'silverguard-knight': 2,
      'arclyte-sentinel': 2,
      'suntide-maiden': 2,
      'sword-of-akrane': 1,
      // locations
      'agenors-pass': 1,
      'windcliffe-stronghold': 1,
      'the-lost-ruins': 1,
      'day-of-fortitude': 1
    })
  },
  {
    id: 'songhai-starter',
    isGrantedOnAccountCreation: true,
    name: 'Songhai Starter',
    factionId: FACTION_IDS.SONGHAI,
    coverBlueprintId: 'kaleos-xaan',
    mainDeck: toDeckCards({
      // legendary
      'kaleos-xaan': 1,
      // epics
      assassinationProtocol: 1,
      'keshrai-fanblade': 1,
      // rares
      'crimson-stalker': 2,
      'flutter-crane': 2,
      flamewreath: 2,
      geomancer: 1,
      // commons
      ghostLightning: 2,
      'obscuring-blow': 2,
      mistDragonSeal: 1,
      phoenixFire: 2,
      innerFocus: 2,
      calligrapher: 2,
      'kaido-assassin': 2,
      'saberspine-tiger': 2,
      songweaver: 2,
      gorehorn: 2,
      'dagger-kiri': 1,
      // locations
      'whistling-woods': 1,
      austerity: 1, // Forgotten Marsh
      'day-of-conquest': 1,
      'crystal-caverns': 1
    })
  },
  {
    id: 'vetruvian-starter',
    isGrantedOnAccountCreation: true,
    name: 'Vetruvian Starter',
    factionId: FACTION_IDS.VETRUVIAN,
    coverBlueprintId: 'zirix-starstrider',
    mainDeck: toDeckCards({
      // legendary
      'zirix-starstrider': 1,
      // epics
      'portal-guardian': 1,
      'stars-fury': 1,
      // rares
      'ember-censer': 2, // Wildfire Ankh
      pantheran: 2,
      'fireblaze-obelysk': 2,
      'grapnel-paradigm': 1,
      // commons
      blindscorch: 2,
      scionsFirstWish: 2,
      scionsSecondWish: 2,
      quicksand: 2,
      'dune-caster': 2,
      pyromancer: 2,
      'cursed-dervish': 2,
      'ethereal-obelysk': 2,
      corpseCombustion: 2,
      incinera: 1,
      'sword-of-akrane': 1,
      // locations
      'rashas-tomb': 1,
      'crystal-caverns': 1,
      'ashes-of-pain': 1,
      'day-of-conquest': 1
    })
  },
  {
    id: 'abyssian-starter',
    isGrantedOnAccountCreation: true,
    name: 'Abyssian Starter',
    factionId: FACTION_IDS.ABYSSIAN,
    coverBlueprintId: 'lilithe-blightchaser',
    mainDeck: toDeckCards({
      // legendary
      'lilithe-blightchaser': 1,
      // epics
      'reaper-of-the-nine-moons': 1,
      'dark-transformation': 1,
      // rares
      'black-solus': 2,
      'bloodmoon-priestess': 1,
      'shadow-dancer': 1,
      'skull-prophet': 1,
      'arcane-devourer': 1,
      'spectral-blade': 1,
      // commons
      'darkfire-sacrifice': 2,
      'daemonic-lure': 2,
      'void-pulse': 2,
      'dark-seed': 1,
      'soulshatter-pact': 1,
      'grasp-of-agony': 1,
      'abyssal-crawler': 2,
      gloomchaser: 2,
      gibbet: 1,
      jaxi: 2,
      'shadow-watcher': 2,
      'primus-fist': 2,
      // locations
      'day-of-conquest': 1,
      'crystal-caverns': 1,
      'ashes-of-pain': 1,
      'fleeting-thought': 1 // Alcuin Library
    })
  }
];
