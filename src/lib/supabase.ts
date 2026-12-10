// Cliente de Supabase con la publishable key: todo pasa por las RPC `admin_*`, que validan al admin en el servidor.
import { createClient } from '@supabase/supabase-js';

import { makeApi } from './api.ts';
import { env } from './env.ts';

export const SESSION_STORAGE_KEY = 'yasono-panel-auth';

export const supabase = createClient(env.supabaseUrl ?? 'http://localhost', env.supabaseKey ?? 'missing', {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, storageKey: SESSION_STORAGE_KEY },
});

export const api = makeApi(supabase);
