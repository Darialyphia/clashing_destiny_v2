import type { DatabaseReader, DatabaseWriter } from '../../_generated/server';
import type { UserId } from '../../users/entities/user.entity';
import type { OwnedCosmetic } from '../cosmetic.constants';

export class OwnedCosmeticReadRepository {
  static INJECTION_KEY = 'ownedCosmeticReadRepo' as const;

  constructor(private ctx: { db: DatabaseReader }) {}

  async getByOwnerId(ownerId: UserId): Promise<OwnedCosmetic[]> {
    const docs = await this.ctx.db
      .query('ownedCosmetics')
      .withIndex('by_owner_id_kind_item_id', q => q.eq('ownerId', ownerId))
      .collect();

    return docs.map(({ kind, itemId }) => ({ kind, itemId }));
  }
}

export class OwnedCosmeticRepository {
  static INJECTION_KEY = 'ownedCosmeticRepo' as const;

  constructor(private ctx: { db: DatabaseWriter }) {}

  async getByOwnerId(ownerId: UserId) {
    return new OwnedCosmeticReadRepository(this.ctx).getByOwnerId(ownerId);
  }

  /** Does nothing if the player already owns it. */
  async grant(ownerId: UserId, { kind, itemId }: OwnedCosmetic) {
    const owned = await this.ctx.db
      .query('ownedCosmetics')
      .withIndex('by_owner_id_kind_item_id', q =>
        q.eq('ownerId', ownerId).eq('kind', kind).eq('itemId', itemId)
      )
      .first();
    if (owned) return;

    await this.ctx.db.insert('ownedCosmetics', { ownerId, kind, itemId });
  }
}
