import type { Doc, Id } from '../../_generated/dataModel';
import { Entity } from '../../shared/entity';
import type { Override } from '@game/shared';
import { Username } from '../username';
import { Email } from '../../utils/email';
import { MMR_SETTINGS } from '../../game/game.constants';
import type { Rating } from '../../game/gameRatings';

export type UserId = Id<'users'>;
export type UserDoc = Doc<'users'>;
export type UserData = Override<UserDoc, { username: Username; email: Email }>;

export class User extends Entity<UserId, UserData> {
  static from(doc: UserDoc) {
    return new User(doc._id, {
      ...doc,
      email: new Email(doc.email),
      username: new Username(doc.username)
    });
  }

  constructor(id: Id<'users'>, data: UserData) {
    super(id, data);
  }

  get username() {
    return this.data.username;
  }

  get email() {
    return this.data.email;
  }

  get passwordHash() {
    return this.data.passwordHash;
  }

  changePassword(passwordHash: string) {
    this.data.passwordHash = passwordHash;
  }

  get mmr() {
    return this.data.mmr;
  }

  get rating(): Rating {
    return {
      mmr: this.data.mmr,
      deviation: this.data.mmrDeviation ?? MMR_SETTINGS.INITIAL_DEVIATION,
      volatility: this.data.mmrVolatility ?? MMR_SETTINGS.INITIAL_VOLATILITY
    };
  }

  updateRating(rating: Rating) {
    this.data.mmr = rating.mmr;
    this.data.mmrDeviation = rating.deviation;
    this.data.mmrVolatility = rating.volatility;
  }

  get slug() {
    return this.data.slug;
  }

  rename(name: string) {
    this.data.username = new Username(name);
    this.data.slug = this.data.username.toSlug();
  }
}
