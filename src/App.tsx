// Sin sesión: «Entrar con Google». Con sesión: el servidor decide si es admin (`admin_summary`, 42501 = no).
import { Navigate, Route, Routes } from 'react-router';

import { Status } from './components/ui.tsx';
import { toPanelError } from './lib/api.ts';
import { missingEnv } from './lib/env.ts';
import { UserIdContext, useSummary } from './lib/queries.ts';
import { useSession } from './lib/session.ts';
import { AuthShell, Denied, SignIn, SignOutButton } from './screens/Auth.tsx';
import { BusinessDetail } from './screens/BusinessDetail.tsx';
import { Businesses } from './screens/Businesses.tsx';
import { Layout } from './screens/Layout.tsx';
import { Log } from './screens/Log.tsx';
import { Requests } from './screens/Requests.tsx';
import { Settings } from './screens/Settings.tsx';
import { Summary } from './screens/Summary.tsx';
import { Yapes } from './screens/Yapes.tsx';
import type { Session } from '@supabase/supabase-js';

export function App() {
  const session = useSession();

  if (missingEnv.length) {
    return (
      <AuthShell title="Entrar al panel" mascot="neutral">
        <Status type="error" title="Falta configurar el panel" description={`Revisa las variables: ${missingEnv.join(', ')}.`} />
      </AuthShell>
    );
  }
  if (session === undefined) {
    return <AuthShell title="Entrar al panel"><Status type="loading" title="Verificando acceso…" /></AuthShell>;
  }
  if (!session) return <SignIn />;
  return (
    <UserIdContext.Provider value={session.user.id}>
      <AdminGate session={session} />
    </UserIdContext.Provider>
  );
}

function AdminGate({ session }: { session: Session }) {
  const access = useSummary();

  // Solo sin datos: un refresco fallido en segundo plano no tapa el panel que ya cargó.
  if (access.error && access.data === undefined) {
    const e = toPanelError(access.error);
    if (e.kind === 'denied') return <Denied />;
    return (
      <AuthShell title="Entrar al panel" mascot="neutral">
        <Status
          type="error"
          title="No pudimos verificar el acceso"
          description={e.message}
          action={e.kind === 'auth' ? undefined : () => void access.refetch()}
          label="Reintentar"
        />
        <SignOutButton className="btn secondary" />
      </AuthShell>
    );
  }
  if (access.isPending) {
    return <AuthShell title="Entrar al panel"><Status type="loading" title="Verificando acceso…" /></AuthShell>;
  }

  return (
    <Routes>
      <Route element={<Layout session={session} />}>
        <Route index element={<Navigate to="/resumen" replace />} />
        <Route path="resumen" element={<Summary />} />
        <Route path="solicitudes" element={<Requests />} />
        <Route path="negocios" element={<Businesses />} />
        <Route path="negocios/:id" element={<BusinessDetail />} />
        <Route path="yapes" element={<Yapes />} />
        <Route path="configuracion" element={<Settings />} />
        <Route path="registro" element={<Log />} />
        <Route path="*" element={<Navigate to="/resumen" replace />} />
      </Route>
    </Routes>
  );
}
