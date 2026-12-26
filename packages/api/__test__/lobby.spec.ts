import { describe, expect, it } from 'vitest';
import {
  Lobby,
  type LobbyDoc,
  type LobbyId
} from '../src/convex/lobby/entities/lobby.entity';
import {
  LOBBY_STATUS,
  LOBBY_USER_ROLES,
  LOBBY_VISIBILITY
} from '../src/convex/lobby/lobby.constants';

const makeLobby = (overrides: Partial<LobbyDoc> = {}) => {
  const id = 'lobby' as LobbyId;
  return new Lobby(id, {
    _id: id,
    _creationTime: 0,
    name: 'Test lobby',
    ownerId: 'alice' as LobbyDoc['ownerId'],
    status: LOBBY_STATUS.WAITING_FOR_PLAYERS,
    messages: [],
    options: { disableTurnTimers: false, teachingMode: false },
    ...overrides
  });
};

const STARTED_STATUSES = [LOBBY_STATUS.CREATING_GAME, LOBBY_STATUS.ONGOING];

describe('Lobby', () => {
  it('seats new users as players until the lobby is full', () => {
    const lobby = makeLobby();
    expect(lobby.canJoin()).toBe(true);
    expect(lobby.getRoleForNewUser(1)).toBe(LOBBY_USER_ROLES.PLAYER);
    expect(lobby.getRoleForNewUser(2)).toBe(LOBBY_USER_ROLES.SPECTATOR);
  });

  it.each(STARTED_STATUSES)('can only be joined as a spectator when %s', status => {
    const lobby = makeLobby({ status });
    expect(lobby.canJoin()).toBe(true);
    expect(lobby.getRoleForNewUser(2)).toBe(LOBBY_USER_ROLES.SPECTATOR);
    // a player left the lobby during the game
    expect(lobby.getRoleForNewUser(1)).toBe(LOBBY_USER_ROLES.SPECTATOR);
  });

  it.each(STARTED_STATUSES)("doesn't let users change role when %s", status => {
    expect(makeLobby().canChangeRoles()).toBe(true);
    expect(makeLobby({ status }).canChangeRoles()).toBe(false);
  });

  it.each(Object.values(LOBBY_STATUS))(
    'can never be joined when private, even when %s',
    status => {
      expect(makeLobby({ status, visibility: LOBBY_VISIBILITY.PRIVATE }).canJoin()).toBe(
        false
      );
    }
  );
});
