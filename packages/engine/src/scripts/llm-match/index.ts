import Anthropic from '@anthropic-ai/sdk';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { loadDeck } from './decks';
import { Budget, EFFORTS, isModelName, MODELS, type Effort } from './models';
import {
  PLAYER_IDS,
  runMatch,
  type Contestant,
  type Controller,
  type MatchResult
} from './run-match';

const USAGE = `
Plays games between the heuristic AI and Claude, or two of either.

  npm run llm-match -- --p1 haiku:songhai-starter --p2 heuristic:vetruvian-starter

  --p1, --p2     <controller>:<deck>
                 controller: heuristic, ${Object.keys(MODELS).join(', ')}
                 deck: a premade deck id, or the path of a .json file
  --seed         seed of the game (default: random). With several games: seed-1, seed-2...
  --games        number of games (default: 1)
  --max-cost     most to spend on the API for the whole run, in USD (default: 1)
  --effort       ${EFFORTS.join(', ')} (default: low)
  --no-guide     do not give the strategy guide of their deck to LLMs
  --out          output folder (default: llm-matches)
`.trim();

const parseContestant = async (value: string, useGuide: boolean): Promise<Contestant> => {
  // only the first colon: a Windows path has one too
  const [, controller, deckId] = /^([^:]+):(.+)$/.exec(value) ?? [];
  if (!controller || (controller !== 'heuristic' && !isModelName(controller))) {
    throw new Error(`Invalid player "${value}"\n\n${USAGE}`);
  }
  const deck = await loadDeck(deckId);
  return {
    controller: controller as Controller,
    deck: useGuide ? deck : { ...deck, guide: null }
  };
};

const parsePositiveNumber = (name: string, value: string) => {
  const number = Number(value);
  if (!(number > 0)) throw new Error(`--${name} must be a positive number`);
  return number;
};

const getEngineCommit = () => {
  const git = (...args: string[]) =>
    execFileSync('git', args, { encoding: 'utf8' }).trim();
  try {
    return {
      commit: git('rev-parse', 'HEAD'),
      // card changes that are not committed: the commit alone is not enough to replay the game
      hasUncommittedChanges: git('status', '--porcelain', '--', 'src') !== ''
    };
  } catch {
    return null;
  }
};

const printResult = (seed: string, result: MatchResult) => {
  const { p1, p2 } = result.victoryPoints;
  const winner = result.winners[0];
  const title = winner
    ? `${winner} wins (${result.contestants[winner].controller}, ${result.contestants[winner].deck})`
    : result.isDraw
      ? 'Draw'
      : 'No result';
  console.log(
    `\n[${seed}] ${title} - ${p1}-${p2} VP, ${result.turns} turns, ${result.outcome}, ${(result.durationMs / 1000).toFixed(0)}s`
  );
  if (result.error) console.log(`  error: ${result.error}`);
  if (result.rejectedInputs) console.log(`  rejected inputs: ${result.rejectedInputs}`);
  for (const id of PLAYER_IDS) {
    const llm = result.llm[id];
    if (!llm) continue;
    const { usage } = llm;
    console.log(
      `  ${id} ${result.contestants[id].controller}: ${llm.calls} calls, $${llm.cost.toFixed(4)}, ${llm.averageDurationMs}ms per call, ` +
        `${llm.fallbacks} fallbacks, ${llm.disagreementsWithHeuristic} different from the heuristic AI\n` +
        `    tokens: ${usage.input} input, ${usage.cacheWrite} cache write, ${usage.cacheRead} cache read, ${usage.output} output`
    );
  }
};

const main = async () => {
  const { values } = parseArgs({
    options: {
      p1: { type: 'string' },
      p2: { type: 'string' },
      seed: { type: 'string', default: Math.random().toString(36).slice(2, 8) },
      games: { type: 'string', default: '1' },
      'max-cost': { type: 'string', default: '1' },
      effort: { type: 'string', default: 'low' },
      'no-guide': { type: 'boolean', default: false },
      out: { type: 'string', default: 'llm-matches' },
      help: { type: 'boolean', default: false }
    }
  });
  if (values.help || !values.p1 || !values.p2) {
    console.log(USAGE);
    return;
  }
  if (!EFFORTS.includes(values.effort as Effort)) {
    throw new Error(`--effort must be one of: ${EFFORTS.join(', ')}`);
  }

  const contestants: [Contestant, Contestant] = [
    await parseContestant(values.p1, !values['no-guide']),
    await parseContestant(values.p2, !values['no-guide'])
  ];
  const games = Math.ceil(parsePositiveNumber('games', values.games));
  const budget = new Budget(parsePositiveNumber('max-cost', values['max-cost']));
  const engine = getEngineCommit();
  const runId = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
  fs.mkdirSync(values.out, { recursive: true });

  for (const { controller, deck } of contestants) {
    if (controller !== 'heuristic' && !deck.guide) {
      console.log(`No strategy guide for ${controller} playing ${deck.name}`);
    }
  }

  let client: Anthropic | null = null;
  const getClient = () => {
    if (client) return client;
    const apiKey = process.env.CLAUDE_API_KEY;
    if (!apiKey) throw new Error('CLAUDE_API_KEY is missing from packages/engine/.env');
    client = new Anthropic({ apiKey, maxRetries: 4 });
    return client;
  };

  const results: MatchResult[] = [];
  for (let index = 1; index <= games; index++) {
    const seed = games === 1 ? values.seed : `${values.seed}-${index}`;
    const fileName = [
      runId,
      ...contestants.map(c => `${c.controller}-${c.deck.name}`),
      seed
    ].join('_');
    const filePath = path.join(values.out, fileName);

    const { result, fatalError, systemPrompts } = await runMatch({
      seed,
      contestants,
      effort: values.effort as Effort,
      budget,
      getClient,
      // written as they come, so that they are kept if the run is interrupted
      onDecision: record =>
        fs.appendFileSync(`${filePath}.decisions.jsonl`, `${JSON.stringify(record)}\n`),
      onTurnEnd: game => {
        const [p1, p2] = game.playerSystem.players;
        console.log(
          `[${seed}] turn ${game.turnSystem.elapsedTurns}: ${p1.victoryPoints}-${p2.victoryPoints} VP, $${budget.spent.toFixed(4)} spent`
        );
      }
    });
    results.push(result);
    fs.writeFileSync(
      `${filePath}.json`,
      JSON.stringify(
        { seed, effort: values.effort, engine, ...result, systemPrompts },
        null,
        2
      )
    );
    printResult(seed, result);
    console.log(`  saved to ${filePath}.json`);
    // the next games would fail the same way
    if (fatalError) break;
  }

  if (results.length > 1) {
    const count = (predicate: (result: MatchResult) => boolean) =>
      results.filter(predicate).length;
    const draws = count(r => r.isDraw);
    const wins = PLAYER_IDS.map(id => count(r => r.winners[0] === id));
    console.log(
      `\n${results.length} games: p1 ${wins[0]} - ${wins[1]} p2, ${draws} draws, ${results.length - wins[0] - wins[1] - draws} without a result. $${budget.spent.toFixed(4)} spent.`
    );
  }
};

main().then(
  // games leave timers behind
  () => process.exit(0),
  error => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  }
);
