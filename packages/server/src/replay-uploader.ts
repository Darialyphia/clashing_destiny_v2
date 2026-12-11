import type { ConvexHttpClient } from 'convex/browser';
import { api, type GameId, type ReplayStorageId } from '@game/api';
import type { GameReplay } from '@game/engine/src/game/replay';

/**
 * Uploads the replay of a finished game to convex file storage and links it to the game.
 * A failure is only logged: the game is finished either way.
 */
export const uploadReplay = async (
  convexHttpClient: ConvexHttpClient,
  gameId: GameId,
  replay: GameReplay
) => {
  let storageId: ReplayStorageId | null = null;
  try {
    const { uploadUrl } = await convexHttpClient.mutation(
      api.games.generateReplayUploadUrl,
      { gameId, apiKey: process.env.CONVEX_API_KEY! }
    );
    // this game gets no replay
    if (!uploadUrl) return;

    const response = await fetch(uploadUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(replay)
    });
    if (!response.ok) {
      throw new Error(`Upload failed with status ${response.status}`);
    }
    ({ storageId } = (await response.json()) as { storageId: ReplayStorageId });

    await convexHttpClient.mutation(api.games.saveReplay, {
      gameId,
      storageId,
      engineVersion: replay.engineVersion,
      apiKey: process.env.CONVEX_API_KEY!
    });
  } catch (err) {
    console.error('[REPLAY UPLOADER] Failed to upload replay', gameId, err);
    if (storageId) {
      await discardUpload(convexHttpClient, gameId, storageId);
    }
  }
};

// a file no game links to would never be deleted
const discardUpload = async (
  convexHttpClient: ConvexHttpClient,
  gameId: GameId,
  storageId: ReplayStorageId
) => {
  try {
    await convexHttpClient.mutation(api.games.discardReplayUpload, {
      gameId,
      storageId,
      apiKey: process.env.CONVEX_API_KEY!
    });
  } catch (err) {
    console.error('[REPLAY UPLOADER] Failed to discard replay file', storageId, err);
  }
};
