import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { api } from './api';
import { apiErrorMessage, type ErrorMap } from './errors';

export type Paged<T> = { data: T[]; total: number; page: number; limit: number };
type Params = Record<string, string | number | boolean | null | undefined>;

/** `?a=1&b=2`, skipping empty values. The only place query strings are built. */
export function buildQuery(params: Params = {}) {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') search.set(key, String(value));
  }
  const text = search.toString();
  return text ? `?${text}` : '';
}

/** Query keys start with the path, so a mutation can refresh every list under that path. */
export function useApiQuery<T>(path: string, params?: Params, enabled = true) {
  return useQuery({ queryKey: [path, params ?? {}], queryFn: () => api<T>(path + buildQuery(params)), enabled });
}

export function usePaged<T>(path: string, params?: Params) {
  return useQuery({
    queryKey: [path, params ?? {}],
    queryFn: () => api<Paged<T>>(path + buildQuery(params)),
    placeholderData: keepPreviousData,
  });
}

type MutationOptions<V, R> = {
  request: (values: V) => Promise<R>;
  /** Path prefixes whose cached queries are refreshed after success, e.g. ['/appointments']. */
  invalidate?: string[];
  /** i18n key of the success toast. */
  successKey?: string;
  errorMap?: ErrorMap;
  onSuccess?: (result: R, values: V) => void;
};

/** Every write in the app: one place for the error toast, the success toast and the cache refresh. */
export function useApiMutation<V = void, R = unknown>({
  request,
  invalidate = [],
  successKey,
  errorMap,
  onSuccess,
}: MutationOptions<V, R>) {
  const { t } = useTranslation();
  const client = useQueryClient();
  return useMutation({
    mutationFn: request,
    onSuccess: (result, values) => {
      void client.invalidateQueries({
        predicate: (q) => invalidate.some((prefix) => String(q.queryKey[0]).startsWith(prefix)),
      });
      if (successKey) toast.success(t(successKey));
      onSuccess?.(result, values);
    },
    onError: (error) => toast.error(apiErrorMessage(error, t, errorMap)),
  });
}
