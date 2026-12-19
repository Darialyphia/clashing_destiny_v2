import Anthropic from '@anthropic-ai/sdk';
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { z } from 'zod';
import type { CardBlueprint } from '../../card/card-blueprint';
import { CARD_KINDS } from '../../card/card.enums';
import {
  FACTIONS,
  isDeckFactionId,
  isEligibleForDeckFaction,
  type DeckFactionId,
  type FactionId
} from '../../card/factions/factions';
import { CARDS_DICTIONARY } from '../../card/sets';
import { defaultConfig as config } from '../../config';
import { describeBlueprint, describeKeywords, describeMentionedCards } from './card-text';
import { getDeckErrors } from './decks';
import {
  Budget,
  EFFORTS,
  getCost,
  isModelName,
  MODELS,
  type Effort,
  type ModelName,
  type TokenUsage
} from './models';
import { RULES } from './prompt';

const USAGE = `
Asks Claude to build the best deck it can for each faction, from every collectable card.

  npm run llm-decks -- --factions SONGHAI,LYONAR

  --factions     default: LYONAR,SONGHAI,VETRUVIAN
  --model        ${Object.keys(MODELS).join(', ')} (default: opus)
  --effort       ${EFFORTS.join(', ')} (default: high)
  --max-cost     most to spend on the API for the whole run, in USD (default: 2)
  --out          output folder (default: llm-decks)
  --print-prompt only print the prompt, without calling the API

Each deck is saved as a .json file that llm-match can play, with its strategy guide as a .md file.
`.trim();

// thinking counts towards it
const MAX_OUTPUT_TOKENS = 32_000;
const MAX_ATTEMPTS = 3;

const answerSchema = z.object({
  name: z.string(),
  gamePlan: z.string(),
  synergies: z.array(z.string()),
  cards: z.array(z.object({ id: z.string(), copies: z.number().int(), why: z.string() })),
  offFactionReasoning: z.string(),
  weaknesses: z.string(),
  closeCuts: z.array(z.object({ id: z.string(), why: z.string() })),
  unclearCards: z.array(z.object({ id: z.string(), question: z.string() }))
});
type Answer = z.infer<typeof answerSchema>;

const object = (properties: Record<string, unknown>) => ({
  type: 'object',
  properties,
  required: Object.keys(properties),
  additionalProperties: false
});
const string = { type: 'string' };
const listOf = (items: unknown) => ({ type: 'array', items });

const ANSWER_JSON_SCHEMA = object({
  name: string,
  gamePlan: string,
  synergies: listOf(string),
  cards: listOf(object({ id: string, copies: { type: 'integer' }, why: string })),
  offFactionReasoning: string,
  weaknesses: string,
  closeCuts: listOf(object({ id: string, why: string })),
  unclearCards: listOf(object({ id: string, question: string }))
});

const deckSize = config.MAX_MAIN_DECK_SIZE;
const locationCount = config.MAX_LOCATION_CARDS;

const INSTRUCTIONS = `
You are an expert deckbuilder for Duelyst Dominion, a two-player card game. You will be asked for the strongest deck you can build for one faction, from the whole card pool below.

The deck must win as often as possible, in best-of-one games, against strong and varied decks of every faction. You do not know the opponent's deck in advance.

How to decide:
- Read the actual text of every card, including the ones of the other factions. This game has its own rules: do not rely on what you know of other card games, or of cards with the same name elsewhere.
- Games are short (at most ${config.MAX_TURNS} turns) and are won with influence on battlefields, not by killing a hero.
- Mana comes from the supply of the cards in your hand, so every card you include is also a source of mana. Check that your average hand can pay for its own cards.
- Consider several different plans before you settle on one.
`.trim();

const DECKBUILDING = `
- A deck belongs to one faction. It has exactly ${deckSize} cards that are not Locations, plus exactly ${locationCount} Locations: ${deckSize + locationCount} cards in total.
- At most ${config.MAX_MAIN_DECK_CARD_COPIES} copies of each card, and at most 1 copy of each Location.
- Neutral cards and Locations fit in every deck without any penalty.
- Cards of the other factions are allowed, in any number. Each is "Off-faction", and gives 1 less supply than written (a supply of 2 becomes 1, a supply of 1 becomes 0). Cards with Loyalty X also cost X more when they are Off-faction. Nothing else changes.
- Your ${locationCount} Locations are shuffled separately and are not drawn. The Locations that enter play come in turn from both players' Location decks, so about half of those in play are yours. They affect both players.
`.trim();

const pool = Object.values(CARDS_DICTIONARY as Record<string, CardBlueprint>).filter(
  blueprint => blueprint.collectable
);

const describePool = () => {
  const groups = new Map<string, CardBlueprint[]>();
  for (const blueprint of pool) {
    const title =
      blueprint.kind === CARD_KINDS.LOCATION
        ? 'Locations'
        : FACTIONS[(blueprint as { factionId: FactionId }).factionId].name;
    groups.set(title, [...(groups.get(title) ?? []), blueprint]);
  }
  return [...groups]
    .map(
      ([title, cards]) =>
        `## ${title}\n${cards.map(card => `- id "${card.id}": ${describeBlueprint(card)}`).join('\n')}`
    )
    .join('\n\n');
};

const buildSystemPrompt = () =>
  [
    INSTRUCTIONS,
    `<rules>\n${RULES}\n</rules>`,
    `<keywords>\nA number after a keyword replaces its X.\n${describeKeywords()}\n</keywords>`,
    `<deckbuilding>\n${DECKBUILDING}\n</deckbuilding>`,
    `<card_pool>\nMinion stats are influence/attack/health.\n\n${describePool()}\n</card_pool>`,
    `<other_cards>\nCards created by others. They cannot be put in a deck.\n${describeMentionedCards([Object.fromEntries(pool.map(card => [card.id, 1]))])}\n</other_cards>`
  ].join('\n\n');

const buildRequest = (factionId: DeckFactionId) =>
  `
Build the strongest ${FACTIONS[factionId].name} deck you can.

Answer with:
- "name": a short name for the deck.
- "gamePlan": how to play it, for someone who will pilot it: what to do early, how to win battlefields, what to keep or replace in the opening hand. 100 to 200 words.
- "synergies": the 3 to 6 most important interactions between its cards.
- "cards": the ${deckSize} cards and the ${locationCount} Locations, with the exact ids of the card pool. "why" is one short sentence.
- "offFactionReasoning": why these Off-faction cards are worth 1 less supply, or why you use none.
- "weaknesses": what beats this deck.
- "closeCuts": up to 6 cards you nearly included, and why you did not.
- "unclearCards": cards whose text you were not sure how to read, if any.
`.trim();

const toCopies = (answer: Answer) => {
  const copies: Record<string, number> = {};
  for (const { id, copies: count } of answer.cards)
    copies[id] = (copies[id] ?? 0) + count;
  return copies;
};

const getErrors = (answer: Answer, factionId: DeckFactionId) => {
  const copies = toCopies(answer);
  const errors = getDeckErrors({ name: answer.name, factionId, copies, guide: null });
  for (const id of Object.keys(copies)) {
    const blueprint = (CARDS_DICTIONARY as Record<string, CardBlueprint>)[id];
    if (!blueprint) errors.push(`There is no card with the id "${id}".`);
    else if (!blueprint.collectable) errors.push(`"${id}" cannot be put in a deck.`);
  }
  if (errors.length) {
    const isLocation = (id: string) =>
      (CARDS_DICTIONARY as Record<string, CardBlueprint>)[id]?.kind ===
      CARD_KINDS.LOCATION;
    const count = (locations: boolean) =>
      Object.entries(copies)
        .filter(([id]) => isLocation(id) === locations)
        .reduce((total, [, amount]) => total + amount, 0);
    errors.push(
      `It has ${count(false)} cards that are not Locations (${deckSize} needed) and ${count(true)} Locations (${locationCount} needed).`
    );
  }
  return errors;
};

const buildDeck = async (options: {
  client: Anthropic;
  model: ModelName;
  effort: Effort;
  budget: Budget;
  systemPrompt: string;
  factionId: DeckFactionId;
}) => {
  const { client, model, effort, budget, systemPrompt, factionId } = options;
  const messages: Anthropic.MessageParam[] = [
    { role: 'user', content: buildRequest(factionId) }
  ];

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    budget.assertCanAfford(
      model,
      systemPrompt.length + JSON.stringify(messages).length,
      MAX_OUTPUT_TOKENS
    );
    const response = await client.messages
      .stream({
        model: MODELS[model].id,
        max_tokens: MAX_OUTPUT_TOKENS,
        thinking: { type: 'adaptive' },
        output_config: {
          effort,
          format: { type: 'json_schema', schema: ANSWER_JSON_SCHEMA }
        },
        // the same for every faction, so it is cached
        system: [
          { type: 'text', text: systemPrompt, cache_control: { type: 'ephemeral' } }
        ],
        messages
      })
      .finalMessage();

    const usage: TokenUsage = {
      input: response.usage.input_tokens,
      cacheWrite: response.usage.cache_creation_input_tokens ?? 0,
      cacheRead: response.usage.cache_read_input_tokens ?? 0,
      output: response.usage.output_tokens
    };
    const cost = getCost(model, usage);
    budget.add(cost);
    console.log(
      `[${factionId}] attempt ${attempt}: $${cost.toFixed(4)}, ${usage.output} output tokens`
    );
    if (response.stop_reason !== 'end_turn') {
      throw new Error(`The answer stopped early: ${response.stop_reason}`);
    }

    const text = response.content.find(block => block.type === 'text')?.text ?? '';
    const answer = answerSchema.parse(JSON.parse(text));
    const errors = getErrors(answer, factionId);
    if (!errors.length) return answer;

    console.log(`[${factionId}] invalid deck: ${errors.join(' ')}`);
    messages.push(
      { role: 'assistant', content: response.content },
      {
        role: 'user',
        content: `This deck is not legal:\n${errors.map(error => `- ${error}`).join('\n')}\n\nFix it and give the whole answer again.`
      }
    );
  }
  throw new Error(`No legal deck after ${MAX_ATTEMPTS} attempts`);
};

const save = (
  out: string,
  factionId: DeckFactionId,
  answer: Answer,
  meta: { model: ModelName; effort: Effort }
) => {
  const filePath = path.join(out, `${factionId.toLowerCase()}-${meta.model}`);
  const { cards, ...details } = answer;
  fs.writeFileSync(
    `${filePath}.json`,
    JSON.stringify(
      {
        factionId,
        cards: toCopies(answer),
        ...meta,
        ...details,
        cardReasons: Object.fromEntries(cards.map(card => [card.id, card.why]))
      },
      null,
      2
    )
  );
  // llm-match gives it to an LLM that plays this deck
  fs.writeFileSync(
    `${filePath}.md`,
    `${answer.gamePlan}\n\n${answer.synergies.map(synergy => `- ${synergy}`).join('\n')}\n`
  );
  return `${filePath}.json`;
};

const printDeck = (factionId: DeckFactionId, answer: Answer) => {
  console.log(`\n${FACTIONS[factionId].name}: ${answer.name}\n${answer.gamePlan}\n`);
  for (const { id, copies, why } of answer.cards) {
    const blueprint = (CARDS_DICTIONARY as Record<string, CardBlueprint>)[id];
    const offFaction = isEligibleForDeckFaction(blueprint, factionId)
      ? ''
      : ' (Off-faction)';
    console.log(`  ${copies}x ${blueprint.name}${offFaction} - ${why}`);
  }
  console.log(`\nOff-faction: ${answer.offFactionReasoning}`);
};

const main = async () => {
  const { values } = parseArgs({
    options: {
      factions: { type: 'string', default: 'LYONAR,SONGHAI,VETRUVIAN' },
      model: { type: 'string', default: 'opus' },
      effort: { type: 'string', default: 'high' },
      'max-cost': { type: 'string', default: '2' },
      out: { type: 'string', default: 'llm-decks' },
      'print-prompt': { type: 'boolean', default: false },
      help: { type: 'boolean', default: false }
    }
  });
  if (values.help) {
    console.log(USAGE);
    return;
  }
  const factionIds = values.factions.toUpperCase().split(',');
  const { model, effort } = values;
  const maxCost = Number(values['max-cost']);
  if (!factionIds.every(isDeckFactionId)) throw new Error(`Unknown faction\n\n${USAGE}`);
  if (!isModelName(model)) throw new Error(`Unknown model "${model}"\n\n${USAGE}`);
  if (!EFFORTS.includes(effort as Effort)) {
    throw new Error(`--effort must be one of: ${EFFORTS.join(', ')}`);
  }
  if (!(maxCost > 0)) throw new Error('--max-cost must be a positive number');

  const systemPrompt = buildSystemPrompt();
  if (values['print-prompt']) {
    console.log(`${systemPrompt}\n\n=====\n\n${buildRequest(factionIds[0])}`);
    return;
  }

  const apiKey = process.env.CLAUDE_API_KEY;
  if (!apiKey) throw new Error('CLAUDE_API_KEY is missing from packages/engine/.env');
  const client = new Anthropic({ apiKey, maxRetries: 4 });
  const budget = new Budget(maxCost);
  fs.mkdirSync(values.out, { recursive: true });

  // one after the other, so that the next ones read the cached prompt
  for (const factionId of factionIds) {
    const meta = { model, effort: effort as Effort };
    const answer = await buildDeck({ client, budget, systemPrompt, factionId, ...meta });
    const filePath = save(values.out, factionId, answer, meta);
    printDeck(factionId, answer);
    console.log(`\nsaved to ${filePath}, $${budget.spent.toFixed(4)} spent so far`);
  }
};

main().catch(error => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
