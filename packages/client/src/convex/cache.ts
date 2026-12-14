import {
  getFunctionName,
  type FunctionArgs,
  type FunctionReference,
  type FunctionReference_future
} from 'convex/server';
import type { ConvexVueClient } from './client';

const DEFAULT_EXPIRATION_MS = 300_000; // 5 minutes
const DEFAULT_MAX_ENTRIES = 250;

export type ConvexQueryCacheOptions = {
  expiration?: number;
  maxIdleEntries?: number;
  debug?: boolean;
};

/**
 * Implementation of the query cache.
 */

type SubKey = string;
type QueryKey = string;
type CachedQuery = {
  refs: Set<string>;
  evictTimer: number | null; // SetTimeout
  unsub: () => void;
};

export class CacheRegistry {
  queries: Map<QueryKey, CachedQuery>;
  subs: Map<SubKey, QueryKey>;
  convex: ConvexVueClient;
  timeout: number;
  maxIdleEntries: number;
  idle: number;

  constructor(convex: ConvexVueClient, options: ConvexQueryCacheOptions) {
    this.queries = new Map();
    this.subs = new Map();
    this.convex = convex;
    this.idle = 0;
    this.timeout = options.expiration ?? DEFAULT_EXPIRATION_MS;
    this.maxIdleEntries = options.maxIdleEntries ?? DEFAULT_MAX_ENTRIES;
    if (options.debug ?? false) {
      const weakThis = new WeakRef(this);
      const debugInterval = setInterval(() => {
        const r = weakThis.deref();
        if (r === undefined) {
          clearInterval(debugInterval);
        } else {
          r.debug();
        }
      }, 3000);
    }
  }

  // Enable a new subscription.
  start<
    Query extends FunctionReference<'query'> | FunctionReference_future<'query'>
  >(
    id: string,
    queryKey: string,
    query: Query,
    args: FunctionArgs<Query>
  ): void {
    let entry = this.queries.get(queryKey);
    this.subs.set(id, queryKey);
    if (entry === undefined) {
      entry = {
        refs: new Set(),
        evictTimer: null,
        // We only need to hold open subscriptions, we don't care about updates.
        unsub: this.convex.client.subscribe(getFunctionName(query), args)
          .unsubscribe
      };
      this.queries.set(queryKey, entry);
    } else if (entry.evictTimer !== null) {
      this.idle -= 1;
      clearTimeout(entry.evictTimer);
      entry.evictTimer = null;
    }
    entry.refs.add(id);
  }
  // End a previous subscription.
  end(id: string) {
    const queryKey = this.subs.get(id);
    if (queryKey) {
      this.subs.delete(id);
      const cq = this.queries.get(queryKey);
      cq?.refs.delete(id);
      // None left?
      if (cq?.refs.size === 0) {
        const remove = () => {
          cq.unsub();
          this.queries.delete(queryKey);
        };
        if (this.idle == this.maxIdleEntries) {
          remove();
        } else {
          this.idle += 1;
          const evictTimer = window.setTimeout(() => {
            this.idle -= 1;
            remove();
          }, this.timeout);
          cq.evictTimer = evictTimer;
        }
      }
    }
  }
  debug() {
    console.log('DEBUG CACHE');
    console.log(`IDLE = ${this.idle}`);
    console.log(' SUBS');
    for (const [k, v] of this.subs.entries()) {
      console.log(`  ${k} => ${v}`);
    }
    console.log(' QUERIES');
    for (const [k, v] of this.queries.entries()) {
      console.log(`  ${k} => ${v.refs.size} refs, evict = ${v.evictTimer}`);
    }
    console.log('~~~~~~~~~~~~~~~~~~~~~~');
  }
}
