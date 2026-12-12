import type { DatabaseReader, DatabaseWriter } from '../../_generated/server';
import type { UserId } from '../../users/entities/user.entity';

const getOwnedIds = async (db: DatabaseReader, ownerId: UserId) => {
  const docs = await db
    .query('ownedFoilEffects')
    .withIndex('by_owner_id', q => q.eq('ownerId', ownerId))
    .collect();

  return docs.map(doc => doc.effectId);
};

export class FoilEffectReadRepository {
  static INJECTION_KEY = 'foilEffectReadRepo' as const;

  constructor(private ctx: { db: DatabaseReader }) {}

  /** The default foil effect is not listed, as every player has it. */
  async getOwnedIds(ownerId: UserId) {
    return getOwnedIds(this.ctx.db, ownerId);
  }
}

export class FoilEffectRepository {
  static INJECTION_KEY = 'foilEffectRepo' as const;

  constructor(private ctx: { db: DatabaseWriter }) {}

  /** The default foil effect is not listed, as every player has it. */
  async getOwnedIds(ownerId: UserId) {
    return getOwnedIds(this.ctx.db, ownerId);
  }

  async grant(ownerId: UserId, effectId: string) {
    const ownedIds = await this.getOwnedIds(ownerId);
    if (ownedIds.includes(effectId)) return;

    await this.ctx.db.insert('ownedFoilEffects', { ownerId, effectId });
  }
}
