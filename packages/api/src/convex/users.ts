import { v } from 'convex/values';
import {
  internalMutationWithContainer,
  mutationWithContainer,
  queryWithContainer
} from './shared/container';
import { internal } from './_generated/api';
import { Password } from './utils/password';
import { DeleteAccountUseCase } from './users/usecases/deleteAccount.usecase';
import { AccountDataEraser } from './users/services/accountDataEraser.service';
import { GetUserSettingsUseCase } from './users/usecases/getUserSettings.usecase';
import { SaveUserSettingsUseCase } from './users/usecases/saveUserSettings.usecase';
import { CheckInUseCase } from './users/usecases/checkIn.usecase';

export const settings = queryWithContainer({
  args: {},
  handler: async ctx => {
    const usecase = ctx.resolve<GetUserSettingsUseCase>(
      GetUserSettingsUseCase.INJECTION_KEY
    );

    return usecase.execute();
  }
});

export const saveSettings = mutationWithContainer({
  args: {
    version: v.number(),
    settings: v.record(v.string(), v.any())
  },
  handler: async (ctx, args) => {
    const usecase = ctx.resolve<SaveUserSettingsUseCase>(
      SaveUserSettingsUseCase.INJECTION_KEY
    );

    return usecase.execute({ version: args.version, settings: args.settings });
  }
});

export const checkIn = mutationWithContainer({
  args: {},
  handler: async ctx => {
    const usecase = ctx.resolve<CheckInUseCase>(CheckInUseCase.INJECTION_KEY);

    return usecase.execute();
  }
});

export const deleteAccount = mutationWithContainer({
  args: { password: v.string() },
  handler: async (ctx, input) => {
    const usecase = ctx.resolve<DeleteAccountUseCase>(DeleteAccountUseCase.INJECTION_KEY);

    return usecase.execute({ password: new Password(input.password) });
  }
});

// erases what deleteAccount couldn't in one go, a batch at a time
export const eraseAccountData = internalMutationWithContainer({
  args: { userId: v.id('users') },
  handler: async (ctx, input) => {
    const isErased = await ctx
      .resolve<AccountDataEraser>(AccountDataEraser.INJECTION_KEY)
      .eraseBatch(input.userId);

    if (!isErased) {
      await ctx.scheduler.runAfter(0, internal.users.eraseAccountData, input);
    }
  }
});
