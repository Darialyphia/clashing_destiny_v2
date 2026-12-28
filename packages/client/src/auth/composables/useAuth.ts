import { useHomeRoute } from '@/shared/composables/useHomeRoute';
import { useSafeInject } from '@/shared/composables/useSafeInject';
import {
  useConvexAction,
  useConvexMutation,
  type ActionReference,
  useConvexQuery,
  type MutationReference,
  type QueryReference,
  type UseConvexQueryOptions
} from '@/convex/composables';
import type { SessionId } from '@game/api';
import type { Ref } from 'vue';
import type { RouteLocationNormalized, RouteLocationRaw } from 'vue-router';
import type { FunctionArgs } from 'convex/server';
import { useLocalStorage } from '@vueuse/core';

type AuthContext = {
  sessionId: Ref<SessionId | null>;
};

export const AUTH_INJECTION_KEY = Symbol(
  'AuthContext'
) as InjectionKey<AuthContext>;

export const provideAuth = () => {
  const sessionId = useLocalStorage(
    'clashing-destiny-session-id',
    null as SessionId | null
  );

  const router = useRouter();
  const homeRoute = useHomeRoute();

  /** The page that asked to log in, with ?redirect=<its path>. Only a path: never another website. */
  const routeAfterLogin = (from: RouteLocationNormalized): RouteLocationRaw => {
    const { redirect } = from.query;
    return typeof redirect === 'string' && /^\/(?![/\\])/.test(redirect)
      ? redirect
      : homeRoute.value;
  };

  router.beforeEach((to): RouteLocationRaw | undefined => {
    if (to.meta.requiresAuth && !sessionId.value) {
      return { name: 'Login' };
    }
    if (to.meta.publicOnly && sessionId.value) {
      return routeAfterLogin(to);
    }
  });

  watch(
    sessionId,
    () => {
      if (!sessionId.value && router.currentRoute.value.meta.requiresAuth) {
        router.push({ name: 'Login' });
      }
      if (sessionId.value && router.currentRoute.value.meta.publicOnly) {
        router.push(routeAfterLogin(router.currentRoute.value));
      }
    },
    { immediate: true }
  );

  provide(AUTH_INJECTION_KEY, { sessionId });
};

export const useAuth = () => {
  return useSafeInject(AUTH_INJECTION_KEY);
};

/**
 * A query about the player's account: it only runs while logged in.
 * Use `useConvexQuery` for one that works without an account.
 */
export const useAuthedQuery = <Query extends QueryReference>(
  query: Query,
  args: MaybeRefOrGetter<Omit<FunctionArgs<Query>, 'sessionId'>>,
  options: UseConvexQueryOptions = { enabled: true }
) => {
  const { sessionId } = useAuth();
  return useConvexQuery(
    query,
    computed(() => ({ ...toValue(args), sessionId: sessionId.value })),
    {
      ...options,
      // logging out clears the session before the page is gone
      enabled: computed(
        () => !!sessionId.value && (unref(options.enabled) ?? true)
      )
    }
  );
};

export const useAuthedAction = <Action extends ActionReference>(
  ...args: Parameters<typeof useConvexAction<Action>>
) => {
  const { sessionId } = useAuth();
  const { mutate, ...rest } = useConvexAction(...args);

  return {
    ...rest,
    mutate(actionArgs: Omit<Action['_args'], 'sessionId'>) {
      return mutate({
        ...actionArgs,
        sessionId: sessionId.value
      });
    }
  };
};

export const useAuthedMutation = <Mutation extends MutationReference>(
  ...args: Parameters<typeof useConvexMutation<Mutation>>
) => {
  const { sessionId } = useAuth();
  const { mutate, ...rest } = useConvexMutation(...args);

  return {
    ...rest,
    mutate(mutationArgs: Omit<Mutation['_args'], 'sessionId'>) {
      return mutate({
        ...mutationArgs,
        sessionId: sessionId.value
      });
    }
  };
};
