import { describe, expect, test, vi } from 'vitest';
import type { AuthSession } from '../src/convex/auth/entities/session.entity';
import {
  Lobby,
  type LobbyDoc,
  type LobbyId
} from '../src/convex/lobby/entities/lobby.entity';
import { LOBBY_STATUS } from '../src/convex/lobby/lobby.constants';
import type { LobbyRepository } from '../src/convex/lobby/repositories/lobby.repository';
import { UpdateLobbyOptionsUseCase } from '../src/convex/lobby/usecases/updateLobbyOptions.usecase';

const lobbyId = 'lobby' as LobbyId;
const initialOptions = { disableTurnTimers: false, teachingMode: false };
const newOptions = { disableTurnTimers: true, teachingMode: true };

const updateAs = (userId: string | null) => {
  const lobby = new Lobby(lobbyId, {
    _id: lobbyId,
    ownerId: 'owner',
    status: LOBBY_STATUS.WAITING_FOR_PLAYERS,
    options: initialOptions
  } as LobbyDoc);
  const save = vi.fn();
  const usecase = new UpdateLobbyOptionsUseCase({
    lobbyRepo: { getById: async () => lobby, save } as unknown as LobbyRepository,
    session: userId ? ({ userId } as AuthSession) : null
  });

  return { lobby, save, result: usecase.execute({ lobbyId, options: newOptions }) };
};

describe('lobby options', () => {
  test('can be changed by the owner of the lobby', async () => {
    const { lobby, save, result } = updateAs('owner');

    await expect(result).resolves.toEqual({ success: true });
    expect(lobby.options).toEqual(newOptions);
    expect(save).toHaveBeenCalledWith(lobby);
  });

  test.each([
    ['another player', 'guest'],
    ['someone who is not logged in', null]
  ])('cannot be changed by %s', async (_, userId) => {
    const { lobby, save, result } = updateAs(userId);

    await expect(result).rejects.toThrow();
    expect(lobby.options).toEqual(initialOptions);
    expect(save).not.toHaveBeenCalled();
  });
});
