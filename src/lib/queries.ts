// Consultas y acciones con TanStack Query. Todas las claves empiezan por `admin` y el id del usuario: tras cada acción
// se invalidan juntas (la cola, los Negocios, los Yapes, el resumen y el registro cambian a la vez) y nunca se mezcla
// lo que vio otra cuenta. Solo se reintenta sin red.
import { QueryClient, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { createContext, useContext } from 'react';

import { shouldRetry } from './api.ts';
import { api } from './supabase.ts';

export function makeQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: shouldRetry, staleTime: 15_000, refetchOnWindowFocus: true },
      mutations: { retry: false },
    },
  });
}

/** Id del usuario con sesión (lo pone la App). */
export const UserIdContext = createContext<string>('');
const useUid = () => useContext(UserIdContext);

export const keys = {
  summary: (uid: string) => ['admin', uid, 'summary'] as const,
  requests: (uid: string) => ['admin', uid, 'requests', 'pending'] as const,
  businesses: (uid: string) => ['admin', uid, 'businesses'] as const,
  payments: (uid: string) => ['admin', uid, 'collector-payments'] as const,
  settings: (uid: string) => ['admin', uid, 'settings'] as const,
  actions: (uid: string, businessId?: string) => ['admin', uid, 'actions', businessId ?? 'all'] as const,
};

export const useSummary = () => useQuery({ queryKey: keys.summary(useUid()), queryFn: api.summary });
/** La cola se revisa sola cada 30 s: es la pantalla del día a día. */
export const usePendingRequests = () =>
  useQuery({ queryKey: keys.requests(useUid()), queryFn: api.pendingRequests, refetchInterval: 30_000 });
export const useBusinesses = () => useQuery({ queryKey: keys.businesses(useUid()), queryFn: api.businesses });
export const useCollectorPayments = () => useQuery({ queryKey: keys.payments(useUid()), queryFn: api.collectorPayments });
export const usePlanSettings = () => useQuery({ queryKey: keys.settings(useUid()), queryFn: api.planSettings });
export const useActions = (businessId?: string) =>
  useQuery({ queryKey: keys.actions(useUid(), businessId), queryFn: () => api.actions(businessId) });

/** Acción de admin: nunca se reintenta sola; al terminar bien, refresca todo lo del panel. */
export function useAdminMutation<A, R>(fn: (args: A) => Promise<R> | PromiseLike<R>) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (args: A) => fn(args),
    onSuccess: () => client.invalidateQueries({ queryKey: ['admin'] }),
  });
}
