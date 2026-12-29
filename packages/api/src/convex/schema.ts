import { defineSchema } from 'convex/server';

import { authSchemas } from './auth/auth.schema';
import { userSchemas } from './users/user.schemas';
import { matchmakingSchemas } from './matchmaking/matchmaking.schemas';
import { deckSchemas } from './deck/deck.schemas';
import { gameSchemas } from './game/game.schemas';
import { cardSchemas } from './card/card.schema';
import { friendSchemas } from './friend/friend.schemas';
import { lobbySchemas } from './lobby/lobby.schemas';
import { giftSchemas } from './gift/gift.schemas';
import { cosmeticSchemas } from './cosmetic/cosmetic.schemas';
import { currencySchemas } from './currency/currency.schemas';
import { tutorialSchemas } from './tutorial/tutorial.schemas';
import { balanceSchemas } from './balance/balance.schemas';
import { featureFlagSchemas } from './featureFlag/featureFlag.schemas';
import { contestSchemas } from './contest/contest.schemas';

export default defineSchema({
  ...authSchemas,
  ...userSchemas,
  ...matchmakingSchemas,
  ...deckSchemas,
  ...gameSchemas,
  ...cardSchemas,
  ...friendSchemas,
  ...lobbySchemas,
  ...giftSchemas,
  ...cosmeticSchemas,
  ...currencySchemas,
  ...tutorialSchemas,
  ...balanceSchemas,
  ...featureFlagSchemas,
  ...contestSchemas
});
