// B1 «Entrar con Google» y B2 «Esta cuenta no tiene acceso al panel», con sus estados de carga y error.
// El acceso lo decide el servidor: el panel solo muestra lo que responde `admin_summary` (42501 = no es admin).
import { type ReactNode, useEffect, useRef, useState } from 'react';

import { Dialog } from '../components/Dialog.tsx';
import { Brand, Status } from '../components/ui.tsx';
import { env } from '../lib/env.ts';
import { renderGoogleButton } from '../lib/google.ts';
import { useSignOut } from '../lib/session.ts';
import { supabase } from '../lib/supabase.ts';

export function AuthShell({ title, mascot = 'feliz', children }: {
  title: string;
  mascot?: 'feliz' | 'neutral';
  children: ReactNode;
}) {
  useEffect(() => {
    document.title = `${title} · YaSonó`;
  }, [title]);
  return (
    <div className="auth-shell">
      <header className="auth-bar"><Brand /></header>
      <main className="auth-main">
        <section className="auth-card card" aria-label="Acceso al panel">
          <div className="auth-art">
            <img src={`/sonito-${mascot}.png`} alt="" width="146" height="146" />
          </div>
          <div className="auth-copy">
            <p className="eyebrow">Administración</p>
            <h1>{title}</h1>
            {children}
          </div>
        </section>
      </main>
    </div>
  );
}

/** Botón «Salir» con su confirmación. */
export function SignOutButton({ className = 'textbtn' }: { className?: string }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const signOut = useSignOut();
  return (
    <>
      <button type="button" className={className} onClick={() => setOpen(true)}>Salir</button>
      {open && (
        <Dialog
          title="Salir"
          description="Volverás a la pantalla de ingreso."
          confirmLabel="Salir"
          busy={busy}
          onClose={() => setOpen(false)}
          onSubmit={async () => {
            setBusy(true);
            try {
              await signOut();
            } finally {
              setBusy(false);
              setOpen(false);
            }
          }}
        />
      )}
    </>
  );
}

type SignInState = 'loading' | 'ready' | 'signing' | 'error';

export function SignIn() {
  const host = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<SignInState>('loading');
  const [failure, setFailure] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const parent = host.current;
    if (!parent || !env.googleClientId) return;
    let alive = true;
    let stop: () => void = () => {};
    setState('loading');
    // Un intento viejo que termina de cargar tarde no vuelve a configurar Google encima del nuevo.
    renderGoogleButton(parent, env.googleClientId, () => alive, async (token, nonce) => {
      setState('signing');
      setFailure(null);
      const { error } = await supabase.auth.signInWithIdToken({ provider: 'google', token, nonce });
      if (!alive) return;
      if (error) {
        setFailure('No pudimos iniciar sesión con Google. Inténtalo de nuevo.');
        setState('ready');
      }
      // Con sesión, la App pasa sola a verificar el acceso.
    }).then(
      (cancel) => {
        if (!alive) return cancel();
        stop = cancel;
        setState('ready');
      },
      () => {
        if (alive) setState('error');
      },
    );
    return () => {
      alive = false;
      stop();
    };
  }, [attempt]);

  return (
    <AuthShell title="Entrar al panel">
      {state === 'signing' && <Status type="loading" title="Verificando acceso…" />}
      {state === 'error' && (
        <Status
          type="error"
          title="No pudimos iniciar sesión con Google"
          description="Revisa tu conexión e inténtalo de nuevo."
          action={() => setAttempt((n) => n + 1)}
          label="Reintentar"
        />
      )}
      {failure && state === 'ready' && <p className="form-error" role="alert">{failure}</p>}
      <div className="signin-body" hidden={state === 'signing' || state === 'error'}>
        <p className="muted">Usa la cuenta de Google que tiene acceso a la administración de YaSonó.</p>
        {/* El botón oficial de Google, visible (marca y foco de teclado de Google). */}
        <div className="google-wrap" aria-busy={state === 'loading'}>
          {state === 'loading' && <span className="muted">Cargando el botón de Google…</span>}
          <div ref={host} className="google-host" />
        </div>
      </div>
    </AuthShell>
  );
}

export function Denied() {
  return (
    <AuthShell title="Esta cuenta no tiene acceso al panel" mascot="neutral">
      <p className="muted">Sal y vuelve a entrar con una cuenta autorizada.</p>
      <SignOutButton className="btn secondary" />
    </AuthShell>
  );
}
