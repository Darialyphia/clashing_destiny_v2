import { fork } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { loadDeck, type MatchDeck } from './llm-match/decks';
import { Budget } from './llm-match/models';
import { PLAYER_IDS, runMatch, type MatchResult } from './llm-match/run-match';
import type { CardStats } from './llm-match/stats';

const USAGE = `
Plays games between heuristic AIs with every pair of decks, and reports how each deck and the AI fare.

  npm run ai-bench -- --games 20

  --decks     comma separated deck ids or .json paths (default: the four starter decks)
  --games     games per pair of decks, half with each deck playing first (default: 10)
  --workers   games played at the same time (default: CPU count - 2)
  --seed      prefix of the game seeds (default: bench): the same seed and code give the same games
  --cards     a deck id: also report how each of its cards was used, per game
  --out       file to write every game's summary to, as JSON (optional)
`.trim();

// npm scripts run from the root of the package
const SCRIPT_PATH = path.resolve('src/scripts/ai-bench.ts');

const DEFAULT_DECKS = [
  'lyonar-starter',
  'songhai-starter',
  'vetruvian-starter',
  'abyssian-starter'
];

type Job = { seed: string; decks: [string, string] };

// what the report needs from a game: the full match result holds its replay, too big to send around
type GameSummary = {
  seed: string;
  decks: [string, string];
  outcome: MatchResult['outcome'];
  // index of the winning deck in decks, null for a draw or a game without a result
  winner: 0 | 1 | null;
  victoryPoints: [number, number];
  turns: number;
  durationMs: number;
  players: [PlayerSummary, PlayerSummary];
};

type PlayerSummary = {
  played: number;
  scores: number;
  influence: number;
  attacks: number;
  minionsLost: number;
  // influence scored on battlefields lost at the end of the turn
  influenceOnLostBattlefields: number;
  // influence beyond what winning the battlefield needed (one more than the opponent)
  overkillInfluence: number;
  battlefieldsWon: number;
  battlefieldsLost: number;
  // by blueprint id
  cards: Record<string, CardStats>;
};

const summarizePlayer = (result: MatchResult, index: 0 | 1): PlayerSummary => {
  const id = PLAYER_IDS[index];
  const opponentId = PLAYER_IDS[1 - index];
  const cards = Object.values(result.stats.cards[id]);
  const sum = (key: keyof (typeof cards)[number]) =>
    cards.reduce((total, card) => total + card[key], 0);

  const summary: PlayerSummary = {
    played: sum('played'),
    scores: sum('scored'),
    influence: sum('influence'),
    attacks: sum('attacks'),
    minionsLost: sum('died'),
    influenceOnLostBattlefields: 0,
    overkillInfluence: 0,
    battlefieldsWon: 0,
    battlefieldsLost: 0,
    cards: result.stats.cards[id]
  };
  for (const turn of result.stats.turns) {
    for (const zone of ['left', 'right'] as const) {
      const mine = turn.players[id].influence[zone];
      const theirs = turn.players[opponentId].influence[zone];
      if (mine > theirs) {
        summary.battlefieldsWon++;
        summary.overkillInfluence += mine - theirs - 1;
      } else if (mine < theirs) {
        summary.battlefieldsLost++;
        summary.influenceOnLostBattlefields += mine;
      }
    }
  }
  return summary;
};

const playGame = async ({ seed, decks }: Job): Promise<GameSummary> => {
  const [first, second] = await Promise.all(decks.map(loadDeck));
  const { result } = await runMatch({
    seed,
    contestants: [
      { controller: 'heuristic', deck: first },
      { controller: 'heuristic', deck: second }
    ],
    effort: 'low',
    budget: new Budget(0),
    getClient: () => {
      throw new Error('No LLM plays in a benchmark');
    },
    onDecision: () => {},
    onTurnEnd: () => {}
  });
  const winnerId = result.winners[0];
  return {
    seed,
    decks,
    outcome: result.outcome,
    winner: winnerId ? (PLAYER_IDS.indexOf(winnerId) as 0 | 1) : null,
    victoryPoints: [result.victoryPoints.p1, result.victoryPoints.p2],
    turns: result.turns,
    durationMs: result.durationMs,
    players: [summarizePlayer(result, 0), summarizePlayer(result, 1)]
  };
};

/**
 * Worker: plays the games it is sent one at a time, and sends back their summaries
 */
const runWorker = () => {
  // the engine logs a lot: only the summaries matter
  console.log = () => {};
  console.info = () => {};
  console.debug = () => {};
  console.warn = () => {};
  process.on('message', async (job: Job | 'stop') => {
    if (job === 'stop') process.exit(0);
    try {
      process.send!({ type: 'done', summary: await playGame(job) });
    } catch (error) {
      process.send!({
        type: 'failed',
        job,
        error: error instanceof Error ? (error.stack ?? error.message) : String(error)
      });
    }
  });
  process.send!({ type: 'ready' });
};

type WorkerMessage =
  | { type: 'ready' }
  | { type: 'done'; summary: GameSummary }
  | { type: 'failed'; job: Job; error: string };

const runJobs = (jobs: Job[], workerCount: number) =>
  new Promise<GameSummary[]>(resolve => {
    const summaries: GameSummary[] = [];
    const queue = [...jobs];
    let finished = 0;
    let running = Math.min(workerCount, jobs.length);
    const startedAt = Date.now();

    const onFinished = () => {
      finished++;
      const elapsed = (Date.now() - startedAt) / 1000;
      const progress = `${finished}/${jobs.length} games, ${elapsed.toFixed(0)}s elapsed`;
      // redrawn in a terminal, every tenth of the games in a file
      if (process.stdout.isTTY) process.stdout.write(`\r${progress}   `);
      else if (finished % Math.max(1, Math.round(jobs.length / 10)) === 0) {
        console.log(progress);
      }
    };

    for (let index = 0; index < running; index++) {
      const worker = fork(SCRIPT_PATH, ['--worker'], {
        execArgv: ['--import', 'tsx'],
        stdio: ['ignore', 'ignore', 'inherit', 'ipc']
      });
      const next = () => {
        const job = queue.shift();
        if (job) {
          worker.send(job);
          return;
        }
        worker.send('stop');
        running--;
        if (running === 0) {
          if (process.stdout.isTTY) process.stdout.write('\n');
          resolve(summaries);
        }
      };
      worker.on('message', (message: WorkerMessage) => {
        if (message.type === 'done') {
          summaries.push(message.summary);
          onFinished();
        }
        if (message.type === 'failed') {
          console.error(`\n[${message.job.seed}] failed: ${message.error}`);
          onFinished();
        }
        next();
      });
    }
  });

const percent = (part: number, total: number) =>
  total ? `${((part / total) * 100).toFixed(0)}%` : '-';
const average = (total: number, count: number) =>
  count ? (total / count).toFixed(1) : '-';

const printReport = (decks: string[], summaries: GameSummary[]) => {
  const unfinished = summaries.filter(
    s => !['victory_points', 'turn_limit'].includes(s.outcome)
  );
  console.log(`\n${summaries.length} games, ${unfinished.length} without a normal end`);
  for (const s of unfinished) console.log(`  ${s.seed}: ${s.outcome}`);

  console.log('\nWin rate by deck (draws count as half a win)');
  for (const deck of decks) {
    let games = 0;
    let points = 0;
    let firstGames = 0;
    let firstPoints = 0;
    for (const s of summaries) {
      s.decks.forEach((d, index) => {
        if (d !== deck) return;
        const score = s.winner === null ? 0.5 : s.winner === index ? 1 : 0;
        games++;
        points += score;
        if (index === 0) {
          firstGames++;
          firstPoints += score;
        }
      });
    }
    console.log(
      `  ${deck.padEnd(20)} ${percent(points, games).padStart(4)} of ${games} games, ${percent(firstPoints, firstGames)} playing first`
    );
  }

  console.log('\nMatchups (row deck win rate against column deck)');
  console.log(
    `  ${''.padEnd(20)} ${decks.map(d => d.slice(0, 10).padStart(11)).join('')}`
  );
  for (const row of decks) {
    const cells = decks.map(column => {
      if (row === column) return '-'.padStart(11);
      let games = 0;
      let points = 0;
      for (const s of summaries) {
        const index = s.decks.indexOf(row);
        if (index === -1 || s.decks[1 - index] !== column) continue;
        games++;
        points += s.winner === null ? 0.5 : s.winner === index ? 1 : 0;
      }
      return percent(points, games).padStart(11);
    });
    console.log(`  ${row.padEnd(20)} ${cells.join('')}`);
  }

  console.log('\nPer game, by deck');
  const columns = [
    'VP',
    'turns',
    'played',
    'scores',
    'infl.',
    'lostInfl',
    'overkill',
    'attacks',
    'lost'
  ];
  console.log(`  ${''.padEnd(20)} ${columns.map(c => c.padStart(9)).join('')}`);
  for (const deck of decks) {
    const rows = summaries.flatMap(s =>
      s.decks.flatMap((d, index) =>
        d === deck
          ? [{ player: s.players[index], vp: s.victoryPoints[index], turns: s.turns }]
          : []
      )
    );
    const total = (get: (row: (typeof rows)[number]) => number) =>
      average(
        rows.reduce((sum, row) => sum + get(row), 0),
        rows.length
      );
    const values = [
      total(r => r.vp),
      total(r => r.turns),
      total(r => r.player.played),
      total(r => r.player.scores),
      total(r => r.player.influence),
      total(r => r.player.influenceOnLostBattlefields),
      total(r => r.player.overkillInfluence),
      total(r => r.player.attacks),
      total(r => r.player.minionsLost)
    ];
    console.log(`  ${deck.padEnd(20)} ${values.map(v => v.padStart(9)).join('')}`);
  }
  console.log(
    '\n  infl.: influence scored, lostInfl: of it on battlefields lost that turn, overkill: beyond winning by 1'
  );
};

const printCardReport = (deck: string, summaries: GameSummary[]) => {
  const players = summaries.flatMap(s =>
    s.decks.flatMap((d, index) => (d === deck ? [s.players[index]] : []))
  );
  const totals: Record<string, CardStats> = {};
  for (const player of players) {
    for (const [id, card] of Object.entries(player.cards)) {
      const total = (totals[id] ??= {
        played: 0,
        scored: 0,
        influence: 0,
        attacks: 0,
        died: 0
      });
      for (const key of Object.keys(card) as (keyof CardStats)[]) total[key] += card[key];
    }
  }
  const columns: (keyof CardStats)[] = [
    'played',
    'scored',
    'influence',
    'attacks',
    'died'
  ];
  console.log(`\nCards of ${deck}, per game (${players.length} games)`);
  console.log(`  ${''.padEnd(26)} ${columns.map(c => c.padStart(10)).join('')}`);
  const rows = Object.entries(totals).sort(([, a], [, b]) => b.played - a.played);
  for (const [id, card] of rows) {
    const cells = columns.map(c => average(card[c], players.length).padStart(10));
    console.log(`  ${id.padEnd(26)} ${cells.join('')}`);
  }
};

const main = async () => {
  const { values } = parseArgs({
    options: {
      decks: { type: 'string' },
      games: { type: 'string', default: '10' },
      workers: { type: 'string', default: String(Math.max(1, os.cpus().length - 2)) },
      seed: { type: 'string', default: 'bench' },
      out: { type: 'string' },
      cards: { type: 'string' },
      worker: { type: 'boolean', default: false },
      help: { type: 'boolean', default: false }
    }
  });
  if (values.worker) return runWorker();
  if (values.help) {
    console.log(USAGE);
    return;
  }

  const decks = values.decks ? values.decks.split(',') : DEFAULT_DECKS;
  // fails early on an unknown deck
  const loaded: MatchDeck[] = await Promise.all(decks.map(loadDeck));
  const games = Number(values.games);
  if (!(games > 0)) throw new Error('--games must be a positive number');

  const jobs: Job[] = [];
  for (let i = 0; i < loaded.length; i++) {
    for (let j = i + 1; j < loaded.length; j++) {
      for (let game = 0; game < games; game++) {
        const pair: [string, string] =
          game % 2 === 0 ? [decks[i], decks[j]] : [decks[j], decks[i]];
        jobs.push({
          seed: `${values.seed}-${decks[i]}-${decks[j]}-${game}`,
          decks: pair
        });
      }
    }
  }

  console.log(`Playing ${jobs.length} games with ${values.workers} workers`);
  const summaries = await runJobs(jobs, Number(values.workers));
  printReport(decks, summaries);
  if (values.cards) printCardReport(values.cards, summaries);
  if (values.out) {
    fs.writeFileSync(values.out, JSON.stringify(summaries, null, 2));
    console.log(`\nSummaries written to ${values.out}`);
  }
};

void main();
