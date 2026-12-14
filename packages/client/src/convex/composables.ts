import {
  type FunctionReference,
  type FunctionArgs,
  type FunctionReturnType,
  getFunctionName,
  type PaginationOptions,
  type PaginationResult
} from 'convex/server';
import {
  type MaybeRef,
  type MaybeRefOrGetter,
  ref,
  computed,
  unref,
  toValue,
  watch
} from 'vue';
import { CONVEX_INJECTION_KEY, CONVEX_AUTH_INJECTION_KEY } from './plugin';
import { type BetterOmit, type Nullable, type Prettify } from '@game/shared';
import { useSafeInject } from '@/shared/composables/useSafeInject';
import type { OptimisticUpdate } from 'convex/browser';

export const useConvex = () => {
  return useSafeInject(CONVEX_INJECTION_KEY);
};

export const useConvexAuth = () => {
  return useSafeInject(CONVEX_AUTH_INJECTION_KEY);
};

export type UseConvexQueryOptions = {
  enabled?: MaybeRef<boolean>;
};

export type QueryReference = FunctionReference<'query'>;
export const useConvexQuery = <Query extends QueryReference>(
  query: Query,
  args: MaybeRefOrGetter<FunctionArgs<Query>>,
  options: UseConvexQueryOptions = { enabled: true }
) => {
  const client = useConvex();

  const data = ref<FunctionReturnType<Query>>(
    client.client.localQueryResult(getFunctionName(query), toValue(args))
  );
  const error = ref<Nullable<Error>>();

  let unsub: () => void;
  const isEnabled = computed(() => unref(options.enabled) ?? true);

  let resolve: (data: FunctionReturnType<Query>) => void;
  let reject: (err: Error) => void;
  const suspensePromise = new Promise<FunctionReturnType<Query>>((res, rej) => {
    resolve = res;
    reject = rej;
  });

  const bind = () => {
    unsub?.();
    if (isEnabled.value) {
      unsub = client.onUpdate(
        query,
        toValue(args),
        newData => {
          data.value = newData;
          resolve?.(newData);
          error.value = null;
        },
        err => {
          data.value = null;
          reject(err);
          error.value = err;
        }
      );
    }
  };

  watch(isEnabled, bind, { immediate: true });
  watch(() => toValue(args), bind, { deep: true });

  return {
    suspense: () => suspensePromise,
    data,
    error,
    isLoading: computed(() => data.value === undefined)
  };
};

export type PaginatedQueryReference<T> = FunctionReference<
  'query',
  'public',
  { paginationOpts: PaginationOptions },
  PaginationResult<T>
>;

export type PaginatedQueryArgs<
  T,
  Query extends PaginatedQueryReference<T>
> = Prettify<BetterOmit<FunctionArgs<Query>, 'paginationOpts'>>;

const isRecoverableError = (err: Error) => {
  return (
    err.message.includes('InvalidCursor') ||
    err.message.includes('ArrayTooLong') ||
    err.message.includes('TooManyReads') ||
    err.message.includes('TooManyDocumentsRead') ||
    err.message.includes('ReadsTooLarge')
  );
};

export type UseConvexPaginatedQueryOptions = { numItems: number };
export const useConvexPaginatedQuery = <T>(
  query: PaginatedQueryReference<T>,
  args: MaybeRefOrGetter<PaginatedQueryArgs<T, PaginatedQueryReference<T>>>,
  options: { numItems: number }
) => {
  type PageType = FunctionReturnType<PaginatedQueryReference<T>>;
  const client = useConvex();
  const subscribers = ref<(() => void)[]>([]);

  const pages = ref<PageType[]>([]);
  const isDone = ref(false);
  const error = ref<Nullable<Error>>();
  const lastPage = computed(() => {
    return pages.value.at(-1);
  });
  const isLoadingMore = ref(false);

  let resolve: (data: PageType['page'][]) => void;
  let reject: (err: Error) => void;
  const suspensePromise = new Promise<PageType['page'][]>((res, rej) => {
    resolve = res;
    reject = rej;
  });

  const reset = (refetch: boolean) => {
    subscribers.value.forEach(unsub => unsub());
    subscribers.value = [];
    pages.value = [];
    if (refetch) {
      nextTick(() => {
        loadPage(0);
      });
    }
  };

  const loadPage = (index: number) => {
    subscribers.value[index]?.();
    if (pages.value.length) {
      isLoadingMore.value = true;
    }
    subscribers.value[index] = client.onUpdate(
      query,
      {
        ...toValue(args),
        paginationOpts: {
          numItems: options.numItems,
          cursor: pages.value[index - 1]?.continueCursor ?? null
        }
      },
      newPage => {
        // @ts-expect-error some weird erors because of vue's ref unwrapping types makiing the compiler freak out
        pages.value[index] = newPage;
        // @ts-expect-error some weird erors because of vue's ref unwrapping types makiing the compiler freak out
        resolve(pages.value.map(p => p.page));
        error.value = undefined;
        isDone.value = newPage.isDone;
        isLoadingMore.value = false;
      },
      err => {
        error.value = err;
        isLoadingMore.value = false;
        reject(err);
        if (isRecoverableError(err)) {
          reset(false);
        }
      }
    );
  };

  const queryName = computed(() => getFunctionName(query));
  const unwrappedArgs = computed(() => toValue(args));

  watch(queryName, () => reset(true));
  watch(unwrappedArgs, (newArgs, oldArgs) => {
    const hasChanged = JSON.stringify(newArgs) !== JSON.stringify(oldArgs);
    if (hasChanged) reset(true);
  });

  loadPage(0);

  return {
    suspense: () => suspensePromise,
    pages: computed(() => pages.value.map(p => p.page)),
    data: computed(() => pages.value.filter(p => !!p).flatMap(p => p.page)),
    lastPage,
    error,
    isDone,
    isLoading: computed(() => !pages.value.length),
    isLoadingMore,
    loadMore: () => loadPage(pages.value.length),
    reset: () => reset(true)
  };
};

export type MutationReference = FunctionReference<'mutation'>;
export function useConvexMutation<Mutation extends MutationReference>(
  mutation: Mutation,
  {
    onSuccess,
    onError,
    optimisticUpdate
  }: {
    onSuccess?: (data: FunctionReturnType<Mutation>) => void;
    onError?: (err: Error) => void;
    optimisticUpdate?: OptimisticUpdate<FunctionArgs<Mutation>>;
  } = {}
) {
  const convex = useConvex();

  const isLoading = ref(false);
  const error = ref<Nullable<Error>>();

  return {
    isLoading,
    error,
    mutate: async (args: FunctionArgs<Mutation>) => {
      try {
        isLoading.value = true;
        const result = await convex.mutation(mutation, args, {
          optimisticUpdate
        });
        onSuccess?.(result);
        return result;
      } catch (err) {
        error.value = err as Error;
        onError?.(error.value);
      } finally {
        isLoading.value = false;
      }
    }
  };
}

export type ActionReference = FunctionReference<'action'>;
export function useConvexAction<Action extends ActionReference>(
  action: Action,
  {
    onSuccess,
    onError
  }: {
    onSuccess?: (data: FunctionReturnType<Action>) => void;
    onError?: (err: Error) => void;
  } = {}
) {
  const convex = useConvex();

  const isLoading = ref(false);
  const error = ref<Nullable<Error>>();

  return {
    isLoading,
    error,
    mutate: async (args: Action['_args']) => {
      try {
        isLoading.value = true;
        const result = await convex.action(action, args);
        onSuccess?.(result);
        return result;
      } catch (err) {
        error.value = err as Error;
        onError?.(error.value);
      } finally {
        isLoading.value = false;
      }
    }
  };
}
