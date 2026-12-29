import { describe, expect, it } from 'vitest';
import type { AuthSession } from '../src/convex/auth/entities/session.entity';
import { getCardDesignProblem } from '../src/convex/contest/cardDesign';
import { getCardTextProblem, toSafeCardText } from '../src/convex/contest/cardText';
import type { ContestState } from '../src/convex/contest/contest.constants';
import type { CardDesign } from '../src/convex/contest/contest.schemas';
import { rankSubmissions } from '../src/convex/contest/ranking';
import type { ContestReadRepository } from '../src/convex/contest/repositories/contest.repository';
import type {
  ContestSubmissionReadRepository,
  ContestSubmissionRepository
} from '../src/convex/contest/repositories/contestSubmission.repository';
import type {
  ContestVoteReadRepository,
  ContestVoteRepository
} from '../src/convex/contest/repositories/contestVote.repository';
import {
  GetContestResultsUseCase,
  GetContestStandingsUseCase
} from '../src/convex/contest/usecases/getContestStandings.usecase';
import { SubmitCardDesignUseCase } from '../src/convex/contest/usecases/submitCardDesign.usecase';
import { VoteForSubmissionUseCase } from '../src/convex/contest/usecases/voteForSubmission.usecase';
import type { UserId } from '../src/convex/users/entities/user.entity';
import type { UserReadRepository } from '../src/convex/users/repositories/user.repository';

const CARD: CardDesign = {
  name: 'Test Dummy',
  description: '',
  factionId: 'NEUTRAL',
  rarity: 'common',
  spriteId: 'minions/paddo',
  manaCost: 2,
  manaSupply: 2,
  commandment: 1,
  atk: 2,
  maxHp: 2
};

describe('card text', () => {
  const VALID = [
    'Plain text, 2 > 1 & more',
    '<rt-trigger>On Enter</rt-trigger> Add 3 <rt-card>Ion</rt-card> to your deck.',
    '<rt-location locations="battlefield"></rt-location> <rt-timing>End of turn</rt-timing>',
    '<rt-exhaust></rt-exhaust><rt-mana>2</rt-mana>: Draw a card.'
  ];
  it.each(VALID)('accepts %s and leaves it as it is', text => {
    expect(getCardTextProblem(text)).toBeNull();
    expect(toSafeCardText(text)).toBe(text);
  });

  it.each([
    '<script>alert(1)</script>',
    '<img src=x onerror=alert(1)>',
    '<rt-mana onclick="alert(1)">1</rt-mana>',
    '<rt-location locations="hand"></rt-location>',
    '<rt-mana >1</rt-mana>',
    '<RT-MANA>1</RT-MANA>',
    '<rt-dynamic>1</rt-dynamic>',
    // a tag that appears once the ones in it are removed
    '<<rt-mana>script>alert(1)<</rt-mana>/script>'
  ])('refuses %s, and shows it as text', text => {
    expect(getCardTextProblem(text)).not.toBeNull();
    const tags = toSafeCardText(text).match(/<[^>]*>/g) ?? [];
    expect(tags.every(tag => /^<\/?rt-(mana|location)>$/.test(tag))).toBe(true);
  });

  it.each(['<rt-mana>1', '1</rt-mana>', '<rt-mana><rt-card>1</rt-mana></rt-card>'])(
    'refuses %s, whose tags don’t match',
    text => {
      expect(getCardTextProblem(text)).toMatch(/closed|closes/);
    }
  );
});

describe('card design', () => {
  it('accepts silly but whole numbers', () => {
    expect(getCardDesignProblem({ ...CARD, atk: 99, manaCost: 0 })).toBeNull();
  });

  it.each([
    { name: '  ' },
    { name: 'a'.repeat(25) },
    { description: 'a'.repeat(201) },
    { description: '<rt-mana></rt-mana>'.repeat(200) },
    { atk: 1.5 },
    { atk: -1 },
    { atk: NaN },
    { atk: 100 },
    { spriteId: 'spells/fireball' },
    { spriteId: 'minions/../x' }
  ])('refuses %o', change => {
    expect(getCardDesignProblem({ ...CARD, ...change })).not.toBeNull();
  });
});

const setup = (state: ContestState) => {
  const contest = { _id: 'contest', name: 'Contest', state };
  type Submission = {
    _id: string;
    _creationTime: number;
    contestId: string;
    authorId: string;
    card: CardDesign;
    isHidden: boolean;
    place?: number;
  };
  const submissions: Submission[] = [];
  let votes: { _id: string; voterId: string; submissionId: string }[] = [];
  let nextId = 0;

  const repos = {
    contestReadRepo: {
      getCurrent: async () => contest
    } as unknown as ContestReadRepository,
    contestSubmissionReadRepo: {
      getById: async (id: string) => submissions.find(({ _id }) => _id === id) ?? null,
      getByAuthor: async (id: string) =>
        submissions.find(({ authorId }) => authorId === id) ?? null,
      getVisible: async () => submissions.filter(({ isHidden }) => !isHidden)
    } as unknown as ContestSubmissionReadRepository,
    contestSubmissionRepo: {
      create: async (input: Pick<Submission, 'contestId' | 'authorId' | 'card'>) => {
        const _id = `by-${input.authorId}`;
        submissions.push({ ...input, _id, _creationTime: nextId++, isHidden: false });
      },
      updateCard: async (id: string, card: CardDesign) => {
        submissions.find(({ _id }) => _id === id)!.card = card;
      }
    } as unknown as ContestSubmissionRepository,
    contestVoteReadRepo: {
      getByContest: async () => votes,
      getByVoter: async (id: string) => votes.filter(({ voterId }) => voterId === id)
    } as unknown as ContestVoteReadRepository,
    contestVoteRepo: {
      create: async (input: { voterId: string; submissionId: string }) => {
        votes.push({ ...input, _id: `vote${nextId++}` });
      },
      delete: async (id: string) => {
        votes = votes.filter(({ _id }) => _id !== id);
      }
    } as unknown as ContestVoteRepository,
    userReadRepo: {
      getById: async (id: string) => ({ _id: id, username: id, slug: id })
    } as unknown as UserReadRepository
  };

  const as = (userId: string) => {
    const ctx = { ...repos, session: { userId: userId as UserId } as AuthSession };
    const vote = (author: string, isVoted: boolean) =>
      new VoteForSubmissionUseCase(ctx).execute({
        submissionId: `by-${author}` as never,
        isVoted
      });
    return {
      submit: (card: Partial<CardDesign> = {}) =>
        new SubmitCardDesignUseCase(ctx).execute({ card: { ...CARD, ...card } }),
      voteFor: (author: string) => vote(author, true),
      unvote: (author: string) => vote(author, false)
    };
  };

  const getContestStandingsUseCase = new GetContestStandingsUseCase(repos);
  return {
    contest,
    submissions,
    votes: () => votes,
    as,
    standings: () => getContestStandingsUseCase.execute(),
    results: () =>
      new GetContestResultsUseCase({ ...repos, getContestStandingsUseCase }).execute()
  };
};

const setupVote = async (...authors: string[]) => {
  const world = setup('SUBMITTING');
  for (const author of authors) await world.as(author).submit();
  world.contest.state = 'JUDGING';
  return world;
};

describe('submitting a card', () => {
  it('replaces the previous card of the player', async () => {
    const { as, submissions } = setup('SUBMITTING');
    await as('alice').submit();
    await as('bobby').submit();
    await as('alice').submit({ name: '  Better  ' });

    expect(submissions.map(({ authorId, card }) => [authorId, card.name])).toEqual([
      ['alice', 'Better'],
      ['bobby', 'Test Dummy']
    ]);
  });

  it('doesn’t bring back a card hidden by the moderators', async () => {
    const { as, submissions } = setup('SUBMITTING');
    await as('alice').submit();
    submissions[0].isHidden = true;
    await as('alice').submit({ name: 'Sneaky' });
    expect(submissions[0].isHidden).toBe(true);
  });

  it.each(['OFF', 'JUDGING', 'FINISHED'] as const)('is refused while %s', async state => {
    const { as } = setup(state);
    await expect(as('alice').submit()).rejects.toThrow('doesn’t accept cards');
  });

  it('refuses a dangerous text', async () => {
    const { as, submissions } = setup('SUBMITTING');
    await expect(
      as('alice').submit({ description: '<script>alert(1)</script>' })
    ).rejects.toThrow('isn’t supported');
    expect(submissions).toEqual([]);
  });
});

describe('voting', () => {
  it('is for 3 different cards, and can be changed', async () => {
    const { as, votes } = await setupVote('a', 'b', 'c', 'd');
    const voter = as('voter');
    for (const author of ['a', 'a', 'b', 'c']) await voter.voteFor(author);
    expect(votes()).toHaveLength(3);
    await expect(voter.voteFor('d')).rejects.toThrow('already voted for 3');

    await voter.unvote('a');
    await voter.voteFor('d');
    expect(votes().map(({ submissionId }) => submissionId)).toEqual([
      'by-b',
      'by-c',
      'by-d'
    ]);
  });

  it('refuses one’s own card and the hidden ones', async () => {
    const { as, submissions } = await setupVote('a', 'b');
    await expect(as('a').voteFor('a')).rejects.toThrow('your own card');
    submissions[1].isHidden = true;
    await expect(as('a').voteFor('b')).rejects.toThrow('isn’t in the contest');
  });

  it('gives back the vote of a card that was hidden since', async () => {
    const { as, submissions } = await setupVote('a', 'b', 'c', 'd');
    for (const author of ['a', 'b', 'c']) await as('voter').voteFor(author);
    submissions[0].isHidden = true;
    await expect(as('voter').voteFor('d')).resolves.toEqual({ success: true });
  });

  it.each(['OFF', 'SUBMITTING', 'FINISHED'] as const)(
    'is refused while %s, and so is taking a vote back',
    async state => {
      const { as, contest } = await setupVote('a');
      contest.state = state;
      await expect(as('voter').voteFor('a')).rejects.toThrow('isn’t open');
      await expect(as('voter').unvote('a')).rejects.toThrow('isn’t open');
    }
  );
});

describe('the results', () => {
  it('are the 5 cards with the most votes, and secret until the contest is finished', async () => {
    const { as, contest, results, standings } = await setupVote(
      ...['a', 'b', 'c', 'd', 'e', 'f']
    );
    await as('voter').voteFor('f');
    await as('other').voteFor('f');
    await as('other').voteFor('c');

    expect(await results()).toEqual([]);
    expect(await standings()).toHaveLength(6);
    contest.state = 'FINISHED';
    expect(
      (await results()).map(({ author, votes, place }) => [place, author.username, votes])
    ).toEqual([
      [1, 'f', 2],
      [2, 'c', 1],
      [3, 'a', 0],
      [4, 'b', 0],
      [5, 'd', 0]
    ]);
  });

  it('follow the places given by hand', () => {
    const submission = (_id: string, _creationTime: number, place?: number) => ({
      _id,
      _creationTime,
      place
    });
    const votes = ['a', 'a', 'b', 'b', 'c'].map(submissionId => ({ submissionId }));
    const rank = (place?: number) =>
      rankSubmissions(
        [submission('a', 0), submission('b', 1, place), submission('c', 2)],
        votes
      ).map(({ submission, isTied }) => [submission._id, isTied]);

    expect(rank()).toEqual([
      ['a', true],
      ['b', true],
      ['c', false]
    ]);
    expect(rank(1)).toEqual([
      ['b', false],
      ['a', false],
      ['c', false]
    ]);
  });
});
