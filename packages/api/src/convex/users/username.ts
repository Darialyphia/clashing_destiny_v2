import { z } from 'zod';
import { AppError } from '../utils/error';
import slugify from 'slugify';

export const USERNAME_MIN_LENGTH = 3;
export const USERNAME_MAX_LENGTH = 24;

// what other players see in place of a deleted account, ie. in their match history
export const DELETED_USERNAME = 'Deleted player';

export class Username {
  constructor(private _value: string) {
    if (!this.isValid(_value)) {
      throw new AppError('Invalid username');
    }
  }

  get schema() {
    return z.string().trim().min(USERNAME_MIN_LENGTH).max(USERNAME_MAX_LENGTH);
  }

  private isValid(value: string): boolean {
    return this.schema.safeParse(value).success;
  }

  get value(): string {
    return this._value;
  }

  // nobody can register as a deleted account
  get isReserved(): boolean {
    return this._value.trim().toLowerCase() === DELETED_USERNAME.toLowerCase();
  }

  toSlug(): string {
    return slugify(this._value, { lower: true });
  }
}
