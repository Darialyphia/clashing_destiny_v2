import type { DatabaseWriter } from '../../_generated/server';
import {
  CurrencyTransaction,
  type TransactionDoc,
  type TransactionId
} from '../entities/transaction.entity';
import type { UserId } from '../../users/entities/user.entity';
import type { CurrencySource, CurrencyType } from '../currency.constants';

export interface CreateTransactionData {
  userId: UserId;
  currencyType: CurrencyType;
  amount: number;
  balanceBefore: number;
  balanceAfter: number;
  source: CurrencySource;
  sourceId?: string;
  metadata?: any;
}

export class TransactionRepository {
  static INJECTION_KEY = 'transactionRepo' as const;

  constructor(private ctx: { db: DatabaseWriter }) {}

  private buildEntity(doc: TransactionDoc) {
    return new CurrencyTransaction(doc._id, doc);
  }

  async getById(transactionId: TransactionId): Promise<CurrencyTransaction | null> {
    const doc = await this.ctx.db.get(transactionId);
    if (!doc) return null;

    return this.buildEntity(doc);
  }

  async getByUserIdAndSource(userId: UserId, source: CurrencySource) {
    const docs = await this.ctx.db
      .query('currencyTransactions')
      .withIndex('by_user_source', q => q.eq('userId', userId).eq('source', source))
      .collect();

    return docs.map(doc => this.buildEntity(doc));
  }

  async existsForSourceId(source: CurrencySource, sourceId: string) {
    const doc = await this.ctx.db
      .query('currencyTransactions')
      .withIndex('by_source_source_id', q =>
        q.eq('source', source).eq('sourceId', sourceId)
      )
      .first();

    return doc !== null;
  }

  async getBySourceId(source: CurrencySource, sourceId: string) {
    const docs = await this.ctx.db
      .query('currencyTransactions')
      .withIndex('by_source_source_id', q =>
        q.eq('source', source).eq('sourceId', sourceId)
      )
      .collect();

    return docs.map(doc => this.buildEntity(doc));
  }

  async countByUserIdAndSourceSince(
    userId: UserId,
    source: CurrencySource,
    since: number
  ) {
    const docs = await this.ctx.db
      .query('currencyTransactions')
      .withIndex('by_user_source_created', q =>
        q.eq('userId', userId).eq('source', source).gte('createdAt', since)
      )
      .collect();

    return docs.length;
  }

  async create(data: CreateTransactionData): Promise<TransactionId> {
    const transactionId = await this.ctx.db.insert('currencyTransactions', {
      userId: data.userId,
      currencyType: data.currencyType,
      amount: data.amount,
      balanceBefore: data.balanceBefore,
      balanceAfter: data.balanceAfter,
      source: data.source,
      sourceId: data.sourceId,
      metadata: data.metadata,
      createdAt: Date.now()
    });

    return transactionId;
  }
}
