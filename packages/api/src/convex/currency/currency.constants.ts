import type { Values } from '@game/shared';

export const CURRENCY_SOURCES = {
  GAME_VICTORY: 'game_victory', // gold reward when winning a game
  GAME_PARTICIPATION: 'game_participation', // gold reward for playing a matchmaking game
  QUEST_COMPLETION: 'quest_completion', // gold reward for completing a quest
  DAILY_LOGIN: 'daily_login', // gold and gems reward for daily login
  SIGNUP_BONUS: 'signup_bonus', // gold reward when an account is registered
  GIFT: 'gift', // content of a claimed gift
  ACHIEVEMENT: 'achievement', // gold reward for achieving milestones
  SEASON_REWARD: 'season_reward', // end of season rewards
  ADMIN_GRANT: 'admin_grant', // (disputes, manual adjustments, support tickets...)
  BOOSTER_PACK_PURCHASE: 'booster_pack_purchase', // deprecated
  SHOP_PURCHASE: 'shop_purchase', // purchase made in the shop
  PREMIUM_PURCHASE: 'premium_purchase', // premium currency bought with real money through Stripe
  PREMIUM_REFUND: 'premium_refund', // premium currency taken back after a refunded or lost-dispute purchase
  SHOP_OFFER_CONTENT: 'shop_offer_content', // content of a shop offer
  DECRAFTING: 'decrafting', // decrafting items into crafting shards
  CRAFTING: 'crafting' // crafting items using crafting shards
} as const;

export type CurrencySource = Values<typeof CURRENCY_SOURCES>;

export const CURRENCY_TYPES = {
  GOLD: 'gold',
  CRAFTING_SHARDS: 'crafting_shards',
  PREMIUM: 'premium'
} as const;

export type CurrencyType = Values<typeof CURRENCY_TYPES>;

export const CURRENCY_REWARDS = {
  GAME_VICTORY_BASE: 40,
  GAME_PARTICIPATION: 20,
  DAILY_LOGIN: 100,
  DAILY_LOGIN_PREMIUM: 25,
  SIGNUP_BONUS: 100
} as const;

export const GAME_REWARDS_LIMITS = {
  MIN_ELAPSED_TURNS: 2,
  DAILY_GAMES_CAP: 20
} as const;
