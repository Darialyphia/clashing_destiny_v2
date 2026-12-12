import { useSafeInject } from '@/shared/composables/useSafeInject';
import { ref, type Ref, type InjectionKey } from 'vue';

export type ToastVariant = 'success' | 'error' | 'info';

export type ToastAction = {
  label: string;
  onClick: () => void;
  // defaults to primary for the first action, info for the others
  variant?: 'primary' | 'error' | 'info';
};

export type ToastOptions = {
  title: string;
  description?: string;
  variant?: ToastVariant;
  // iconify icon shown in the toast's crest, defaults to one matching the variant
  icon?: string;
  // Infinity keeps the toast until it is dismissed or removed
  duration?: number;
  // lets the caller remove the toast with removeByKey; adding a toast with a key already shown replaces it
  key?: string;
  actions?: ToastAction[];
};

export type ToastItem = {
  id: number;
  key?: string;
  title: string;
  description?: string;
  variant: ToastVariant;
  icon?: string;
  duration: number;
  actions: ToastAction[];
  open: boolean;
};

type ToastContext = {
  toasts: Ref<ToastItem[]>;
  add: (options: ToastOptions) => void;
  remove: (id: number) => void;
  removeByKey: (key: string) => void;
  hasKey: (key: string) => boolean;
};

export const TOAST_INJECTION_KEY = Symbol(
  'TOAST_INJECTION_KEY'
) as InjectionKey<ToastContext>;

export const provideToast = (): ToastContext => {
  const toasts = ref<ToastItem[]>([]);
  let nextId = 0;

  const remove = (id: number) => {
    toasts.value = toasts.value.filter(toast => toast.id !== id);
  };

  const removeByKey = (key: string) => {
    toasts.value = toasts.value.filter(toast => toast.key !== key);
  };

  const hasKey = (key: string) => toasts.value.some(toast => toast.key === key);

  const add = (options: ToastOptions) => {
    if (options.key) removeByKey(options.key);

    const id = nextId++;
    toasts.value.push({
      id,
      key: options.key,
      title: options.title,
      description: options.description,
      variant: options.variant ?? 'info',
      icon: options.icon,
      duration: options.duration ?? 3000,
      actions: options.actions ?? [],
      open: true
    });
  };

  const context = { toasts, add, remove, removeByKey, hasKey };
  provide(TOAST_INJECTION_KEY, context);

  return context;
};

export const useToast = () => {
  return useSafeInject(TOAST_INJECTION_KEY);
};
