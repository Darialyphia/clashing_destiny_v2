/**
 * The text of a card written by a player. Card texts are rendered as HTML, so nothing but these exact tags can go
 * through: no other tag, and no attribute.
 */
const PAIRED_TAGS = ['rt-mana', 'rt-trigger', 'rt-keyword', 'rt-timing', 'rt-card'];
const OPENING_TAGS = [
  ...PAIRED_TAGS.map(tag => `<${tag}>`),
  '<rt-location locations="battlefield">',
  '<rt-location locations="base">',
  '<rt-exhaust>'
];
const CLOSING_TAGS = [...PAIRED_TAGS, 'rt-location', 'rt-exhaust'].map(
  tag => `</${tag}>`
);

const ALLOWED_TAG = [...OPENING_TAGS, ...CLOSING_TAGS].join('|');
const tagName = (tag: string) => tag.match(/rt-[a-z]+/)![0];

/** What players read, without the tags. */
export const stripCardTags = (text: string) =>
  text.replace(new RegExp(ALLOWED_TAG, 'g'), '');

/** Turns whatever isn't an allowed tag into plain text. What comes out is safe to render as a card text. */
export const toSafeCardText = (text: string) =>
  text.replace(new RegExp(`<(?!(?:${ALLOWED_TAG.replaceAll('<', '')}))`, 'g'), '&lt;');

/** Why the text can't be on a card, null when it can. */
export const getCardTextProblem = (text: string): string | null => {
  if (stripCardTags(text).includes('<')) {
    return 'The card text contains a tag that isn’t supported, or a < sign';
  }

  const opened: string[] = [];
  for (const [tag] of text.matchAll(new RegExp(ALLOWED_TAG, 'g'))) {
    const name = tagName(tag);
    if (!tag.startsWith('</')) opened.push(name);
    else if (opened.pop() !== name) return `A </${name}> tag closes nothing`;
  }
  return opened.length ? `The <${opened.at(-1)}> tag is never closed` : null;
};
