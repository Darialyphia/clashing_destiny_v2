import type { Doc } from '../../_generated/dataModel';
import type { DatabaseReader, DatabaseWriter } from '../../_generated/server';
import type { StoredCardSnapshot } from '../balance.schemas';

export class CardChangeReadRepository {
  static INJECTION_KEY = 'cardChangeReadRepo' as const;

  constructor(private ctx: { db: DatabaseReader }) {}

  /** Most recent day first. */
  async getSince(day: number) {
    return this.ctx.db
      .query('cardChanges')
      .withIndex('by_day_card_id', q => q.gte('day', day))
      .order('desc')
      .collect();
  }
}

export class CardChangeRepository {
  static INJECTION_KEY = 'cardChangeRepo' as const;

  constructor(private ctx: { db: DatabaseWriter }) {}

  async getByDayAndCardId(day: number, cardId: string) {
    return this.ctx.db
      .query('cardChanges')
      .withIndex('by_day_card_id', q => q.eq('day', day).eq('cardId', cardId))
      .unique();
  }

  async create(input: {
    cardId: string;
    day: number;
    before: StoredCardSnapshot | null;
    after: StoredCardSnapshot;
  }) {
    await this.ctx.db.insert('cardChanges', { ...input, isHidden: false });
  }

  async updateAfter(id: Doc<'cardChanges'>['_id'], after: StoredCardSnapshot) {
    await this.ctx.db.patch(id, { after });
  }

  async delete(id: Doc<'cardChanges'>['_id']) {
    await this.ctx.db.delete(id);
  }
}
