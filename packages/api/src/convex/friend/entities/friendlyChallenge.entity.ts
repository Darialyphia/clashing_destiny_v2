import type { UserId } from 'lucia';
import type { Doc, Id } from '../../_generated/dataModel';
import { Entity } from '../../shared/entity';
import { FRIENDLY_CHALLENGE_STATUS } from '../friend.constants';
import type { LobbyId } from '../../lobby/entities/lobby.entity';

export type FriendlyChallengeId = Id<'friendlyChallenges'>;
export type FriendlyChallengeDoc = Doc<'friendlyChallenges'>;

export class FriendlyChallenge extends Entity<FriendlyChallengeId, FriendlyChallengeDoc> {
  static from(doc: FriendlyChallengeDoc) {
    return new FriendlyChallenge(doc._id, doc);
  }

  constructor(id: FriendlyChallengeId, data: FriendlyChallengeDoc) {
    super(id, data);
  }

  get challengerId() {
    return this.data.challengerId;
  }

  get challengedId() {
    return this.data.challengedId;
  }

  get status() {
    return this.data.status;
  }

  get lobbyId() {
    return this.data.lobbyId;
  }

  canAccept(userId: UserId) {
    return (
      this.data.challengedId === userId &&
      this.data.status === FRIENDLY_CHALLENGE_STATUS.PENDING
    );
  }

  canDecline(userId: UserId) {
    return (
      this.data.challengedId === userId &&
      this.data.status === FRIENDLY_CHALLENGE_STATUS.PENDING
    );
  }

  canCancel(userId: UserId) {
    return (
      this.data.challengerId === userId &&
      this.data.status === FRIENDLY_CHALLENGE_STATUS.PENDING
    );
  }

  canAcknowledgeDecline(userId: UserId) {
    return (
      this.data.challengerId === userId &&
      this.data.status === FRIENDLY_CHALLENGE_STATUS.DECLINED
    );
  }

  accept(lobbyId: LobbyId) {
    this.data.status = FRIENDLY_CHALLENGE_STATUS.ACCEPTED;
    this.data.lobbyId = lobbyId;
  }

  decline() {
    this.data.status = FRIENDLY_CHALLENGE_STATUS.DECLINED;
  }

  isPending() {
    return this.data.status === FRIENDLY_CHALLENGE_STATUS.PENDING;
  }

  isAccepted() {
    return this.data.status === FRIENDLY_CHALLENGE_STATUS.ACCEPTED;
  }

  isDeclined() {
    return this.data.status === FRIENDLY_CHALLENGE_STATUS.DECLINED;
  }
}
