/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as auth from "../auth.js";
import type * as auth_passwordReset from "../auth/passwordReset.js";
import type * as balance from "../balance.js";
import type * as balance_hasBalanceChange from "../balance/hasBalanceChange.js";
import type * as card_boosterPackPurchase from "../card/boosterPackPurchase.js";
import type * as card_cardCopies from "../card/cardCopies.js";
import type * as cards from "../cards.js";
import type * as contest_cardDesign from "../contest/cardDesign.js";
import type * as contest_cardText from "../contest/cardText.js";
import type * as contest_ranking from "../contest/ranking.js";
import type * as contests from "../contests.js";
import type * as cosmetic_emotes from "../cosmetic/emotes.js";
import type * as cosmetics from "../cosmetics.js";
import type * as crons from "../crons.js";
import type * as currency from "../currency.js";
import type * as currency_gameRewards from "../currency/gameRewards.js";
import type * as currency_premiumPurchase from "../currency/premiumPurchase.js";
import type * as currency_premiumValue from "../currency/premiumValue.js";
import type * as currency_spendingAmount from "../currency/spendingAmount.js";
import type * as deck_premadeDecks from "../deck/premadeDecks.js";
import type * as deck_usecases_grantPremadeDeck from "../deck/usecases/grantPremadeDeck.js";
import type * as decks from "../decks.js";
import type * as email_cleanupEmails from "../email/cleanupEmails.js";
import type * as email_emailConfig from "../email/emailConfig.js";
import type * as featureFlags from "../featureFlags.js";
import type * as friend_conversation from "../friend/conversation.js";
import type * as friends from "../friends.js";
import type * as game_gameRatings from "../game/gameRatings.js";
import type * as game_gameReplays from "../game/gameReplays.js";
import type * as game_gameResults from "../game/gameResults.js";
import type * as games from "../games.js";
import type * as gifts from "../gifts.js";
import type * as http from "../http.js";
import type * as init from "../init.js";
import type * as lobbies from "../lobbies.js";
import type * as lobby_lobbyChat from "../lobby/lobbyChat.js";
import type * as lobby_usecases_setupLobbyGame from "../lobby/usecases/setupLobbyGame.js";
import type * as matchmaking from "../matchmaking.js";
import type * as meta from "../meta.js";
import type * as migrations from "../migrations.js";
import type * as ping from "../ping.js";
import type * as presence from "../presence.js";
import type * as presence_presenceComponent from "../presence/presenceComponent.js";
import type * as profile_profileStats from "../profile/profileStats.js";
import type * as profiles from "../profiles.js";
import type * as shared_container from "../shared/container.js";
import type * as shared_entity from "../shared/entity.js";
import type * as shared_eventEmitter from "../shared/eventEmitter.js";
import type * as shop from "../shop.js";
import type * as shop_catalog from "../shop/catalog.js";
import type * as shop_shopPurchase from "../shop/shopPurchase.js";
import type * as stripe from "../stripe.js";
import type * as tutorial from "../tutorial.js";
import type * as usecase from "../usecase.js";
import type * as users from "../users.js";
import type * as users_accountDeletion from "../users/accountDeletion.js";
import type * as users_username from "../users/username.js";
import type * as utils_appUrl from "../utils/appUrl.js";
import type * as utils_email from "../utils/email.js";
import type * as utils_error from "../utils/error.js";
import type * as utils_password from "../utils/password.js";
import type * as utils_randomString from "../utils/randomString.js";
import type * as utils_rateLimit from "../utils/rateLimit.js";
import type * as utils_stripe from "../utils/stripe.js";
import type * as utils_utcDay from "../utils/utcDay.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  auth: typeof auth;
  "auth/passwordReset": typeof auth_passwordReset;
  balance: typeof balance;
  "balance/hasBalanceChange": typeof balance_hasBalanceChange;
  "card/boosterPackPurchase": typeof card_boosterPackPurchase;
  "card/cardCopies": typeof card_cardCopies;
  cards: typeof cards;
  "contest/cardDesign": typeof contest_cardDesign;
  "contest/cardText": typeof contest_cardText;
  "contest/ranking": typeof contest_ranking;
  contests: typeof contests;
  "cosmetic/emotes": typeof cosmetic_emotes;
  cosmetics: typeof cosmetics;
  crons: typeof crons;
  currency: typeof currency;
  "currency/gameRewards": typeof currency_gameRewards;
  "currency/premiumPurchase": typeof currency_premiumPurchase;
  "currency/premiumValue": typeof currency_premiumValue;
  "currency/spendingAmount": typeof currency_spendingAmount;
  "deck/premadeDecks": typeof deck_premadeDecks;
  "deck/usecases/grantPremadeDeck": typeof deck_usecases_grantPremadeDeck;
  decks: typeof decks;
  "email/cleanupEmails": typeof email_cleanupEmails;
  "email/emailConfig": typeof email_emailConfig;
  featureFlags: typeof featureFlags;
  "friend/conversation": typeof friend_conversation;
  friends: typeof friends;
  "game/gameRatings": typeof game_gameRatings;
  "game/gameReplays": typeof game_gameReplays;
  "game/gameResults": typeof game_gameResults;
  games: typeof games;
  gifts: typeof gifts;
  http: typeof http;
  init: typeof init;
  lobbies: typeof lobbies;
  "lobby/lobbyChat": typeof lobby_lobbyChat;
  "lobby/usecases/setupLobbyGame": typeof lobby_usecases_setupLobbyGame;
  matchmaking: typeof matchmaking;
  meta: typeof meta;
  migrations: typeof migrations;
  ping: typeof ping;
  presence: typeof presence;
  "presence/presenceComponent": typeof presence_presenceComponent;
  "profile/profileStats": typeof profile_profileStats;
  profiles: typeof profiles;
  "shared/container": typeof shared_container;
  "shared/entity": typeof shared_entity;
  "shared/eventEmitter": typeof shared_eventEmitter;
  shop: typeof shop;
  "shop/catalog": typeof shop_catalog;
  "shop/shopPurchase": typeof shop_shopPurchase;
  stripe: typeof stripe;
  tutorial: typeof tutorial;
  usecase: typeof usecase;
  users: typeof users;
  "users/accountDeletion": typeof users_accountDeletion;
  "users/username": typeof users_username;
  "utils/appUrl": typeof utils_appUrl;
  "utils/email": typeof utils_email;
  "utils/error": typeof utils_error;
  "utils/password": typeof utils_password;
  "utils/randomString": typeof utils_randomString;
  "utils/rateLimit": typeof utils_rateLimit;
  "utils/stripe": typeof utils_stripe;
  "utils/utcDay": typeof utils_utcDay;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {
  migrations: import("@convex-dev/migrations/_generated/component.js").ComponentApi<"migrations">;
  stripe: import("@convex-dev/stripe/_generated/component.js").ComponentApi<"stripe">;
  resend: import("@convex-dev/resend/_generated/component.js").ComponentApi<"resend">;
  presence: import("@convex-dev/presence/_generated/component.js").ComponentApi<"presence">;
};
