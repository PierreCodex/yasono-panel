// Sesión de Supabase del navegador: `undefined` mientras se lee, `null` sin sesión. Al salir o al cambiar de cuenta se
// borra todo lo leído (las claves de las consultas llevan además el id del usuario).
import type { Session } from '@supabase/supabase-js';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';

import { forgetGoogleAccount } from './google.ts';
import { supabase } from './supabase.ts';

export function useSession(): Session | null | undefined {
  const client = useQueryClient();
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  const userId = useRef<string | null>(null);

  useEffect(() => {
    let alive = true;
    const apply = (next: Session | null) => {
      const id = next?.user.id ?? null;
      if (id !== userId.current) {
        // SIGNED_OUT o cambio de cuenta: nada de lo que vio el usuario anterior queda en caché.
        client.clear();
        userId.current = id;
      }
      setSession(next);
    };
    supabase.auth.getSession().then(({ data }) => {
      if (alive) apply(data.session);
    }, () => {
      if (alive) apply(null);
    });
    const { data } = supabase.auth.onAuthStateChange((_event, next) => apply(next));
    return () => {
      alive = false;
      data.subscription.unsubscribe();
    };
  }, [client]);
  return session;
}

/** Cierra la sesión de Supabase, olvida la cuenta de Google y borra lo leído. */
export function useSignOut() {
  const client = useQueryClient();
  return async () => {
    forgetGoogleAccount();
    await supabase.auth.signOut().catch(() => undefined);
    // Si el servidor no respondió, la sesión local igual se borra.
    await supabase.auth.signOut({ scope: 'local' }).catch(() => undefined);
    client.clear();
  };
}
