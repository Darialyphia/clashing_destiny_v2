export type TextDiffPart = { type: 'same' | 'removed' | 'added'; text: string };

type Token = { text: string; hasSpaceBefore: boolean };
type Run = { type: TextDiffPart['type']; tokens: Token[] };

// stat changes like +1/+0/+0, then words, then punctuation marks one by one
const TOKEN = /[+-]\d+(?:\/[+-]\d+)*|[\p{L}\p{N}'’]+|[^\s\p{L}\p{N}]/gu;

// below this share of words in common, what is left of the sentence is a coincidence
const MIN_SIMILARITY = 0.4;

const tokenize = (text: string): Token[] =>
  [...text.matchAll(TOKEN)].map(match => ({
    text: match[0],
    hasSpaceBefore: /\s/.test(text[match.index - 1] ?? '')
  }));

const isWord = (token: Token) => /[\p{L}\p{N}]/u.test(token.text);
const countWords = (tokens: Token[]) => tokens.filter(isWord).length;
const isSameToken = (a: Token, b: Token) =>
  a.text.toLowerCase() === b.text.toLowerCase();

const pushTokens = (runs: Run[], type: Run['type'], tokens: Token[]) => {
  if (!tokens.length) return;
  const last = runs.at(-1);
  if (last?.type === type) last.tokens.push(...tokens);
  else runs.push({ type, tokens: [...tokens] });
};

/** Longest common subsequence: the most tokens that both texts have in the same order. */
const diffTokens = (before: Token[], after: Token[]): Run[] => {
  const lengths = Array.from({ length: before.length + 1 }, () =>
    new Array<number>(after.length + 1).fill(0)
  );
  for (let i = before.length - 1; i >= 0; i--) {
    for (let j = after.length - 1; j >= 0; j--) {
      lengths[i][j] = isSameToken(before[i], after[j])
        ? lengths[i + 1][j + 1] + 1
        : Math.max(lengths[i + 1][j], lengths[i][j + 1]);
    }
  }

  const runs: Run[] = [];
  let i = 0;
  let j = 0;
  while (i < before.length || j < after.length) {
    if (
      i < before.length &&
      j < after.length &&
      isSameToken(before[i], after[j])
    ) {
      pushTokens(runs, 'same', [
        {
          text: after[j].text,
          // the first word of a text has no space before it, but needs one if something else comes first in the other text
          hasSpaceBefore: before[i].hasSpaceBefore || after[j].hasSpaceBefore
        }
      ]);
      i++;
      j++;
    } else if (
      j >= after.length ||
      (i < before.length && lengths[i + 1][j] >= lengths[i][j + 1])
    ) {
      pushTokens(runs, 'removed', [before[i++]]);
    } else {
      pushTokens(runs, 'added', [after[j++]]);
    }
  }
  return runs;
};

/**
 * Groups the changes that only have a few words in common between them, as "a b c" replaced by "d e f" is easier to read than
 * every other word being replaced. In each group, what is removed comes first.
 */
const groupChanges = (runs: Run[]): Run[] => {
  type Group = { removed: Token[]; added: Token[] };
  const size = (group: Group) =>
    Math.max(countWords(group.removed), countWords(group.added));

  // changes[n] comes right before same[n]
  const changes: Group[] = [{ removed: [], added: [] }];
  const same: Token[][] = [];
  for (const run of runs) {
    if (run.type === 'same') {
      same.push(run.tokens);
      changes.push({ removed: [], added: [] });
    } else {
      changes.at(-1)![run.type].push(...run.tokens);
    }
  }

  for (let n = 0; n < same.length; ) {
    const common = countWords(same[n]);
    const [previous, next] = [changes[n], changes[n + 1]];
    if (common >= size(previous) || common >= size(next)) {
      n++;
      continue;
    }
    changes.splice(n, 2, {
      removed: [...previous.removed, ...same[n], ...next.removed],
      added: [...previous.added, ...same[n], ...next.added]
    });
    same.splice(n, 1);
    // the group is larger now, the words before it may have become too few
    n = Math.max(0, n - 1);
  }

  const grouped: Run[] = [];
  changes.forEach(({ removed, added }, n) => {
    // a change in punctuation alone isn't worth pointing out
    if (countWords(removed)) pushTokens(grouped, 'removed', removed);
    pushTokens(grouped, countWords(added) ? 'added' : 'same', added);
    pushTokens(grouped, 'same', same[n] ?? []);
  });
  return grouped;
};

const toParts = (runs: Run[]): TextDiffPart[] => {
  const parts: TextDiffPart[] = [];
  const push = (type: TextDiffPart['type'], text: string) => {
    const last = parts.at(-1);
    if (last?.type === type) last.text += text;
    else parts.push({ type, text });
  };

  runs.forEach(({ type, tokens }, n) => {
    const isReplacement = type === 'added' && runs[n - 1]?.type === 'removed';
    // spaces are kept out of the changes, so they aren't struck through or highlighted
    if (n > 0 && (tokens[0].hasSpaceBefore || isReplacement)) push('same', ' ');
    push(
      type,
      tokens
        .map((token, i) =>
          i > 0 && token.hasSpaceBefore ? ` ${token.text}` : token.text
        )
        .join('')
    );
  });
  return parts;
};

/**
 * What was removed from and added to a text, word by word. Empty if the words are the same.
 * A text that was mostly rewritten is removed and added as a whole.
 */
export const diffText = (before: string, after: string): TextDiffPart[] => {
  const beforeTokens = tokenize(before);
  const afterTokens = tokenize(after);
  const runs = groupChanges(diffTokens(beforeTokens, afterTokens));
  if (runs.every(run => run.type === 'same')) return [];

  const common = countWords(
    runs.filter(run => run.type === 'same').flatMap(run => run.tokens)
  );
  const longest = Math.max(countWords(beforeTokens), countWords(afterTokens));
  if (common / longest >= MIN_SIMILARITY) return toParts(runs);

  const rewritten: Run[] = [];
  pushTokens(rewritten, 'removed', beforeTokens);
  pushTokens(rewritten, 'added', afterTokens);
  return toParts(rewritten);
};
