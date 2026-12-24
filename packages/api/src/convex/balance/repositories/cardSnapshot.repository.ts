import type { Doc } from '../../_generated/dataModel';
import type { DatabaseWriter } from '../../_generated/server';
import type { StoredCardSnapshot } from '../balance.schemas';

export class CardSnapshotRepository {
  static INJECTION_KEY = 'cardSnapshotRepo' as const;

  constructor(private ctx: { db: DatabaseWriter }) {}

  async getByCardId(cardId: string) {
    return this.ctx.db
      .query('cardSnapshots')
      .withIndex('by_card_id', q => q.eq('cardId', cardId))
      .unique();
  }

  async create(input: { cardId: string; addedOn: number; snapshot: StoredCardSnapshot }) {
    await this.ctx.db.insert('cardSnapshots', input);
  }

  async update(id: Doc<'cardSnapshots'>['_id'], snapshot: StoredCardSnapshot) {
    await this.ctx.db.patch(id, { snapshot });
  }
}
