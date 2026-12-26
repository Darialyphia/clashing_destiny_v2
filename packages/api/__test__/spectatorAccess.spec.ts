import { describe, expect, it } from 'vitest';
import { decideSpectatorAccess } from '../src/convex/game/services/spectatorAccess.service';
import type { UserId } from '../src/convex/users/entities/user.entity';

const viewer = 'viewer' as UserId;
const alice = 'alice' as UserId;
const bob = 'bob' as UserId;

const player = (
  userId: UserId,
  { isFriend = false, allowsFriendsToSpectate = true } = {}
) => ({ userId, username: userId, isFriend, allowsFriendsToSpectate });

describe('decideSpectatorAccess', () => {
  it("lets friends watch from their friend's side", () => {
    expect(
      decideSpectatorAccess({
        viewerId: viewer,
        isLobbySpectator: false,
        revealsEveryCard: false,
        players: [player(alice), player(bob, { isFriend: true })]
      })
    ).toEqual({ canSpectate: true, perspective: { kind: 'player', playerId: bob } });
  });

  it('watches from the preferred friend when both players are friends', () => {
    expect(
      decideSpectatorAccess({
        viewerId: viewer,
        isLobbySpectator: false,
        revealsEveryCard: false,
        players: [player(alice, { isFriend: true }), player(bob, { isFriend: true })],
        preferredPlayerId: bob
      })
    ).toEqual({ canSpectate: true, perspective: { kind: 'player', playerId: bob } });
  });

  it("refuses when a friend in the game doesn't let friends spectate", () => {
    expect(
      decideSpectatorAccess({
        viewerId: viewer,
        isLobbySpectator: false,
        revealsEveryCard: false,
        players: [
          player(alice, { isFriend: true }),
          player(bob, { isFriend: true, allowsFriendsToSpectate: false })
        ],
        preferredPlayerId: alice
      })
    ).toEqual({ canSpectate: false, reason: "bob doesn't let friends spectate their games" });
  });

  it("ignores the setting of players who aren't the viewer's friends", () => {
    expect(
      decideSpectatorAccess({
        viewerId: viewer,
        isLobbySpectator: false,
        revealsEveryCard: false,
        players: [
          player(alice, { isFriend: true }),
          player(bob, { allowsFriendsToSpectate: false })
        ]
      }).canSpectate
    ).toBe(true);
  });

  it('refuses players who are not friends with anyone in the game', () => {
    expect(
      decideSpectatorAccess({
        viewerId: viewer,
        isLobbySpectator: false,
        revealsEveryCard: false,
        players: [player(alice), player(bob)]
      }).canSpectate
    ).toBe(false);
  });

  it("shows the lobby's spectators the first player's side by default", () => {
    expect(
      decideSpectatorAccess({
        viewerId: viewer,
        isLobbySpectator: true,
        revealsEveryCard: false,
        players: [player(alice), player(bob)]
      })
    ).toEqual({ canSpectate: true, perspective: { kind: 'player', playerId: alice } });
  });

  it("shows every card to the lobby's spectators when the game reveals them", () => {
    expect(
      decideSpectatorAccess({
        viewerId: viewer,
        isLobbySpectator: true,
        revealsEveryCard: true,
        players: [player(alice), player(bob)]
      })
    ).toEqual({ canSpectate: true, perspective: { kind: 'omniscient', playerId: alice } });
  });

  it("shows every card from the friend's side when the game reveals them", () => {
    expect(
      decideSpectatorAccess({
        viewerId: viewer,
        isLobbySpectator: false,
        revealsEveryCard: true,
        players: [player(alice), player(bob, { isFriend: true })]
      })
    ).toEqual({ canSpectate: true, perspective: { kind: 'omniscient', playerId: bob } });
  });

  it("doesn't let strangers spectate a game that reveals every card", () => {
    expect(
      decideSpectatorAccess({
        viewerId: viewer,
        isLobbySpectator: false,
        revealsEveryCard: true,
        players: [player(alice), player(bob)]
      }).canSpectate
    ).toBe(false);
  });

  it("doesn't let players spectate their own game", () => {
    expect(
      decideSpectatorAccess({
        viewerId: alice,
        isLobbySpectator: true,
        revealsEveryCard: false,
        players: [player(alice), player(bob, { isFriend: true })]
      }).canSpectate
    ).toBe(false);
  });
});
