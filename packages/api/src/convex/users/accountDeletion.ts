import type { TableNames } from '../_generated/dataModel';

export type UserRowsLocator = {
  table: TableNames;
  // an index whose first field is `field`
  index: string;
  field: string;
};

// every row erased with an account, found through the field that holds the user's id
export const ERASED_USER_ROWS: UserRowsLocator[] = [
  { table: 'authSessions', index: 'userId', field: 'userId' },
  { table: 'passwordResetTokens', index: 'by_user', field: 'userId' },
  { table: 'userSettings', index: 'by_user_id', field: 'userId' },
  { table: 'matchmakingUsers', index: 'by_userId', field: 'userId' },
  { table: 'lobbyUsers', index: 'by_user_id', field: 'userId' },
  { table: 'decks', index: 'by_owner_id', field: 'ownerId' },
  { table: 'cards', index: 'by_owner_id', field: 'ownerId' },
  { table: 'boosterPacks', index: 'by_owner_id', field: 'ownerId' },
  { table: 'ownedCosmetics', index: 'by_owner_id_kind_item_id', field: 'ownerId' },
  { table: 'friendRequests', index: 'by_sender_id', field: 'senderId' },
  { table: 'friendRequests', index: 'by_user_id', field: 'receiverId' },
  { table: 'friendlyChallenges', index: 'by_challenger_id', field: 'challengerId' },
  { table: 'friendlyChallenges', index: 'by_challenged_id', field: 'challengedId' },
  { table: 'friendMessages', index: 'by_conversation', field: 'user1Id' },
  { table: 'friendMessages', index: 'by_user2', field: 'user2Id' },
  { table: 'playerBlocks', index: 'by_blocker_id', field: 'blockerId' },
  { table: 'playerBlocks', index: 'by_blocked_id', field: 'blockedId' },
  { table: 'gifts', index: 'by_receiver_id', field: 'receiverId' },
  { table: 'wallets', index: 'by_user', field: 'userId' },
  { table: 'currencyTransactions', index: 'by_user', field: 'userId' },
  { table: 'tutorialProgress', index: 'by_user_id', field: 'userId' },
  { table: 'contestSubmissions', index: 'by_author_id_contest_id', field: 'authorId' },
  { table: 'contestVotes', index: 'by_voter_id_contest_id', field: 'voterId' }
];

// references left in place on purpose, as "table.field", with the reason
export const KEPT_USER_REFERENCES: Record<string, string> = {
  'games.winnerId':
    'past games stay in the other players’ history, the user row is anonymised',
  'gamePlayers.userId':
    'past games stay in the other players’ history, the user row is anonymised',
  'friendMessages.authorId': 'always user1Id or user2Id, so erased with the conversation',
  'lobbies.ownerId':
    'the user leaves their lobby before their data is erased, which deletes a lobby they own',
  'lobbyMessages.authorId':
    'messages are deleted with their lobby, the user row is anonymised'
};
