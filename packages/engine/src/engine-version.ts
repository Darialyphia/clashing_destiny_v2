/**
 * Version of the engine, in the semver format, recorded in every replay so a client
 * can tell whether it is able to play one back.
 *
 * - major: replays recorded before can no longer be played back, ie. the snapshot
 *   or serialized state shape changed in a way the client can't read anymore
 * - minor: new content or behavior that leaves older replays playable
 * - patch: fixes
 *
 * Not to be confused with GAME_VERSION (in @game/shared), which forces deployed
 * clients to update when they can't talk to the backend anymore.
 */
export const ENGINE_VERSION = '1.0.0';
