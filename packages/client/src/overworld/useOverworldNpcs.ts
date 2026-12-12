import type { RouteLocationRaw } from 'vue-router';
import { api, GIFT_STATES } from '@game/api';
import { useAuthedQuery } from '@/auth/composables/useAuth';
import { useGifts } from '@/player/composables/useGifts';
import {
  NPC_PLACEMENTS,
  OVERWORLD_NPC_IDS,
  type NpcPlacement,
  type OverworldNpcId
} from './overworldMap';

type OverworldDestination =
  | 'TutorialHome'
  | 'Matchmaking'
  | 'Lobbies'
  | 'Sandbox'
  | 'Shop'
  | 'Boosters'
  | 'Gifts';

export type OverworldNpcChoice = { label: string; to: RouteLocationRaw };

export type OverworldNpc = NpcPlacement & {
  name: string;
  /** what the player comes to them for */
  destination: string;
  text: string;
  choices: OverworldNpcChoice[];
  /** how many things wait for the player there */
  notificationsCount?: number;
};

// the Back button of the destinations leads here instead of the game mode selection
const goTo = (name: OverworldDestination): RouteLocationRaw => ({
  name,
  query: { from: 'ClientHome' }
});

export const useOverworldNpcs = () => {
  const { data: gifts } = useGifts();
  const { data: unopenedPacks } = useAuthedQuery(api.cards.unopenedPacks, {});

  const unclaimedGiftsCount = computed(
    () =>
      gifts.value?.filter(gift => gift.state === GIFT_STATES.ISSUED).length ?? 0
  );
  const unopenedPacksCount = computed(
    () => unopenedPacks.value?.packs.length ?? 0
  );

  const giftsText = computed(() => {
    const count = unclaimedGiftsCount.value;
    if (count === 0) return 'Nothing new has arrived for you. Come back soon!';
    return count === 1
      ? 'A gift has arrived for you. Would you like to open it?'
      : `${count} gifts have arrived for you. Would you like to open them?`;
  });

  return computed<OverworldNpc[]>(() => {
    const npcs: Record<
      OverworldNpcId,
      Omit<OverworldNpc, keyof NpcPlacement>
    > = {
      [OVERWORLD_NPC_IDS.KALEOS]: {
        name: 'Kaleos',
        destination: 'Learn to Play',
        text: 'A blade is only as sharp as the mind behind it. Ready to train?',
        choices: [{ label: 'Start training', to: goTo('TutorialHome') }]
      },
      [OVERWORLD_NPC_IDS.ZIRIX]: {
        name: 'Zirix',
        destination: 'Matchmaking',
        text: 'Beyond this gate waits an opponent of your own strength. Will you step through?',
        choices: [{ label: 'Find an opponent', to: goTo('Matchmaking') }]
      },
      [OVERWORLD_NPC_IDS.CALLIGRAPHER]: {
        name: 'Calligrapher',
        destination: 'Lobbies',
        text: 'Every Lobby is written in my register. Join one, or let me write down yours.',
        choices: [{ label: 'See the Lobbies', to: goTo('Lobbies') }]
      },
      [OVERWORLD_NPC_IDS.CHRONOMANCER]: {
        name: 'Chronomancer',
        destination: 'Sandbox',
        text: 'Here, you play both sides of the board. The only one you can lose to is yourself.',
        choices: [{ label: 'Practice alone', to: goTo('Sandbox') }]
      },
      [OVERWORLD_NPC_IDS.PANDDO]: {
        name: 'Panddo',
        destination: 'Shop',
        text: 'Booster Packs! Fresh Booster Packs! I carried them all the way up here myself.',
        choices: [
          { label: 'Browse the shop', to: goTo('Shop') },
          ...(unopenedPacksCount.value > 0
            ? [
                {
                  label: `Open my Booster Packs (${unopenedPacksCount.value})`,
                  to: goTo('Boosters')
                }
              ]
            : [])
        ]
      },
      [OVERWORLD_NPC_IDS.AYMARA]: {
        name: 'Aymara Healer',
        destination: 'Gifts',
        text: giftsText.value,
        choices: [{ label: 'See my gifts', to: goTo('Gifts') }],
        notificationsCount: unclaimedGiftsCount.value
      }
    };

    return NPC_PLACEMENTS.map(placement => ({
      ...placement,
      ...npcs[placement.id]
    }));
  });
};
