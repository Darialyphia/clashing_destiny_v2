/// <reference lib="webworker" />
import {
  playAIMatch,
  recordSavedMatch,
  type AIMatchOptions,
  type SavedMatch
} from '@game/engine/src/ai/ai-match';

export type AIMatchWorkerRequest =
  | { type: 'play'; options: AIMatchOptions }
  // the content of a file saved by the llm-match script
  | { type: 'open'; file: string };

export type AIMatchWorkerResponse =
  | { type: 'turn'; turn: number }
  // serialized, as a replay file would be
  | { type: 'done'; replay: string }
  | { type: 'error'; message: string };

const respond = (response: AIMatchWorkerResponse) => self.postMessage(response);

const parseSavedMatch = (file: string) => {
  let match: Partial<SavedMatch> | null = null;
  try {
    match = JSON.parse(file);
  } catch {
    // reported below
  }
  if (!match?.replay || !match.victoryPoints || !match.contestants) {
    throw new Error('This file is not a saved match.');
  }
  return match as SavedMatch;
};

self.addEventListener('message', async ({ data }) => {
  const request = data as AIMatchWorkerRequest;
  const callbacks = {
    onTurnStart: (turn: number) => respond({ type: 'turn', turn })
  };
  try {
    const replay =
      request.type === 'play'
        ? await playAIMatch(request.options, callbacks)
        : await recordSavedMatch(parseSavedMatch(request.file), callbacks);
    respond({ type: 'done', replay: JSON.stringify(replay) });
  } catch (err) {
    console.error('[AI MATCH]', err);
    respond({
      type: 'error',
      message: err instanceof Error ? err.message : String(err)
    });
  }
});
