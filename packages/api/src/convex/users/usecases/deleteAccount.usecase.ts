import type { Scheduler } from 'convex/server';
import { internal } from '../../_generated/api';
import { ensureAuthenticated } from '../../auth/auth.utils';
import type { AuthSession } from '../../auth/entities/session.entity';
import { GAME_STATUS } from '../../game/game.constants';
import type { GameRepository } from '../../game/repositories/game.repository';
import type { LobbyRepository } from '../../lobby/repositories/lobby.repository';
import type { LobbyUserRepository } from '../../lobby/repositories/lobbyUser.repository';
import type { UseCase } from '../../usecase';
import { AppError } from '../../utils/error';
import type { Password } from '../../utils/password';
import { DELETED_USERNAME } from '../username';
import type { User } from '../entities/user.entity';
import type { UserRepository } from '../repositories/user.repository';
import type { AccountDataEraser } from '../services/accountDataEraser.service';

export interface DeleteAccountInput {
  password: Password;
}

export class DeleteAccountUseCase
  implements UseCase<DeleteAccountInput, { success: true }>
{
  static INJECTION_KEY = 'deleteAccountUseCase' as const;

  constructor(
    protected ctx: {
      session: AuthSession | null;
      userRepo: UserRepository;
      gameRepo: GameRepository;
      lobbyRepo: LobbyRepository;
      lobbyUserRepo: LobbyUserRepository;
      accountDataEraser: AccountDataEraser;
      scheduler: Scheduler;
    }
  ) {}

  async execute(input: DeleteAccountInput) {
    const session = ensureAuthenticated(this.ctx.session);
    const user = await this.ctx.userRepo.getById(session.userId);
    if (!user) throw new AppError('User not found');

    if (!(await input.password.verify(user.passwordHash))) {
      throw new AppError('Incorrect password');
    }

    const game = await this.ctx.gameRepo.byUserId(user.id);
    if (
      game &&
      game.status !== GAME_STATUS.FINISHED &&
      game.status !== GAME_STATUS.CANCELLED
    ) {
      throw new AppError('Finish your current game before deleting your account');
    }

    await this.leaveLobbies(user);

    user.anonymise(Date.now());
    await this.ctx.userRepo.save(user);

    await this.ctx.scheduler.runAfter(0, internal.stripe.deleteCustomer, {
      userId: user.id
    });

    // the first batch erases the sessions, so every device is signed out right away
    const isErased = await this.ctx.accountDataEraser.eraseBatch(user.id);
    if (!isErased) {
      await this.ctx.scheduler.runAfter(0, internal.users.eraseAccountData, {
        userId: user.id
      });
    }

    return { success: true } as const;
  }

  // the same as leaving each lobby, so other players aren't left in a lobby without an owner
  private async leaveLobbies(user: User) {
    const lobbyUsers = await this.ctx.lobbyUserRepo.getByUserId(user.id);

    for (const lobbyUser of lobbyUsers) {
      const lobby = await this.ctx.lobbyRepo.getById(lobbyUser.lobbyId);
      if (lobby?.shouldBeDeletedWhenLeftBy(user.id)) {
        await this.ctx.lobbyRepo.delete(lobby.id);
        continue;
      }

      await this.ctx.lobbyUserRepo.delete(lobbyUser.id);
      if (lobby) {
        lobby.renameMessageAuthor(user.username.value, DELETED_USERNAME);
        await this.ctx.lobbyRepo.save(lobby);
      }
    }
  }
}
