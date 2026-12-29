type Ranked<T> = { submission: T; votes: number; isTied: boolean };

/**
 * The submissions from the first place to the last: the most votes first, then the oldest one, except for those that
 * were given a place by hand.
 */
export const rankSubmissions = <
  T extends { _id: string; _creationTime: number; place?: number }
>(
  submissions: T[],
  votes: { submissionId: string }[]
): Ranked<T>[] => {
  const voteCounts = new Map<string, number>();
  for (const { submissionId } of votes) {
    voteCounts.set(submissionId, (voteCounts.get(submissionId) ?? 0) + 1);
  }
  const votesOf = ({ _id }: T) => voteCounts.get(_id) ?? 0;

  const ranked = submissions
    .filter(({ place }) => place === undefined)
    .sort((a, b) => votesOf(b) - votesOf(a) || a._creationTime - b._creationTime);
  const tiedCounts = ranked.map(votesOf);

  submissions
    .filter(({ place }) => place !== undefined)
    .sort((a, b) => a.place! - b.place!)
    .forEach(submission => ranked.splice(submission.place! - 1, 0, submission));

  return ranked.map(submission => {
    const votes = votesOf(submission);
    return {
      submission,
      votes,
      isTied:
        submission.place === undefined &&
        tiedCounts.filter(count => count === votes).length > 1
    };
  });
};
