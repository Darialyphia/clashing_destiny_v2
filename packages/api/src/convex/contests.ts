import { v } from 'convex/values';
import { CARD_DESIGN_VALIDATOR } from './contest/contest.schemas';
import {
  GetContestResultsUseCase,
  GetContestStandingsUseCase
} from './contest/usecases/getContestStandings.usecase';
import { GetContestSubmissionsUseCase } from './contest/usecases/getContestSubmissions.usecase';
import { GetCurrentContestUseCase } from './contest/usecases/getCurrentContest.usecase';
import { GetMyContestEntryUseCase } from './contest/usecases/getMyContestEntry.usecase';
import { SubmitCardDesignUseCase } from './contest/usecases/submitCardDesign.usecase';
import { VoteForSubmissionUseCase } from './contest/usecases/voteForSubmission.usecase';
import {
  internalQueryWithContainer,
  mutationWithContainer,
  queryWithContainer
} from './shared/container';

export const current = queryWithContainer({
  args: {},
  handler: async ctx =>
    ctx
      .resolve<GetCurrentContestUseCase>(GetCurrentContestUseCase.INJECTION_KEY)
      .execute()
});

export const submissions = queryWithContainer({
  args: {},
  handler: async ctx =>
    ctx
      .resolve<GetContestSubmissionsUseCase>(GetContestSubmissionsUseCase.INJECTION_KEY)
      .execute()
});

export const myEntry = queryWithContainer({
  args: {},
  handler: async ctx =>
    ctx
      .resolve<GetMyContestEntryUseCase>(GetMyContestEntryUseCase.INJECTION_KEY)
      .execute()
});

export const results = queryWithContainer({
  args: {},
  handler: async ctx =>
    ctx
      .resolve<GetContestResultsUseCase>(GetContestResultsUseCase.INJECTION_KEY)
      .execute()
});

/** To run from the dashboard before a contest is finished: the ties are to break by hand. */
export const standings = internalQueryWithContainer({
  args: {},
  handler: async ctx =>
    ctx
      .resolve<GetContestStandingsUseCase>(GetContestStandingsUseCase.INJECTION_KEY)
      .execute()
});

export const submit = mutationWithContainer({
  args: { card: CARD_DESIGN_VALIDATOR },
  handler: async (ctx, args) =>
    ctx
      .resolve<SubmitCardDesignUseCase>(SubmitCardDesignUseCase.INJECTION_KEY)
      .execute({ card: args.card })
});

export const vote = mutationWithContainer({
  args: { submissionId: v.id('contestSubmissions'), isVoted: v.boolean() },
  handler: async (ctx, args) =>
    ctx
      .resolve<VoteForSubmissionUseCase>(VoteForSubmissionUseCase.INJECTION_KEY)
      .execute({ submissionId: args.submissionId, isVoted: args.isVoted })
});
